// entra.js: Microsoft Entra ID, the cloud side of Mochi Co.'s accounts (chapter 13, "Cloud kitchen"), and the
// Microsoft Graph PowerShell commands that manage it. The screen is js/apps/entra.js (the Microsoft Entra admin center).
// Everything here looks after our own tenant: sign-in methods, sign-in logs, Conditional Access, enterprise apps and consent.
//
// Accounts: every AD user of Mochi Co. is synced to the cloud by Microsoft Entra Connect (sam@mochico.onmicrosoft.com),
// plus two cloud-only admins: it-admin (the account you use) and breakglass (the emergency account, kept in a safe).
// w.entra = { created, u: { sam: { methods, rereg, revokedAt } }, signins, ca, apps, grants, consent: { user, adminRequests }, audit, names, next }
// Change log: reads 'entra:methods:<sam>', 'entra:user:<sam>', 'entra:ca', 'entra:apps', 'entra:signins', 'entra:audit'.
// Changes: 'entra:user:<sam>:method' (create/delete), ':mfa' (set), ':sessions' (revoke), ':pwd' (resetpwd, cloud-only users),
// 'ca:<id>' (create/set/delete), 'entapp:<id>' (set/delete), 'grant:<id>' (delete), 'entra:consent' (set).
// A synced user's password reset goes back to AD through password writeback, so it stamps the AD account (the sam).
(function () {
  'use strict';
  const A = window.AD, SEC = window.SEC;
  const DAY = 86400000, HOUR = 3600000, MIN = 60000;
  const lc = s => String(s == null ? '' : s).trim().toLowerCase();
  const stamp = (w, id, op, by, d) => SEC.stamp(w, id, op, by || 'gui', d);
  const read = (w, id, by) => SEC.stamp(w, id, 'read', by || 'gui');

  // Stable IDs: the same name always gets the same GUID, so tickets can point at them.
  function hex8(s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); }
  function guid(s) {
    const x = hex8(s) + hex8(s + '#1') + hex8(s + '#2') + hex8(s + '#3');
    return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-${'89ab'[parseInt(x[16], 16) & 3]}${x.slice(17, 20)}-${x.slice(20, 32)}`;
  }
  function b64id(s, n) {
    const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let out = '';
    for (let i = 0; out.length < n; i++) { const x = hex8(s + '|' + i); for (let j = 0; j < 8 && out.length < n; j += 2) out += abc[parseInt(x.slice(j, j + 2), 16) & 63]; }
    return out;
  }

  // ---------------- facts ----------------
  const DOMAIN = 'mochico.onmicrosoft.com';
  const TENANT = { name: 'Mochi Co.', id: guid('tenant:mochi'), domain: DOMAIN, onprem: 'mochi.local', license: 'Microsoft Entra ID P1', sync: 'Microsoft Entra Connect Sync' };
  const ME = 'it-admin@' + DOMAIN;
  // Real role template IDs (the same in every Microsoft tenant).
  const ROLES = {
    'Global Administrator': '62e90394-69f5-4237-9190-012177145e10',
    'Security Administrator': '194ae4cb-b126-40b2-bd5b-6091b380977d',
    'Exchange Administrator': '29232cdf-9323-42fd-ade2-1d097af3e4de',
    'User Administrator': 'fe930be7-5e62-47db-91af-98c3a49a38b1',
    'Privileged Role Administrator': 'e8611ab8-c189-46e8-94e1-60213ab1f814',
    'Conditional Access Administrator': 'b1be1c3e-b65d-4f19-8427-f6fa0d97feb9',
  };
  const ROLE_NAME = {}; for (const k of Object.keys(ROLES)) ROLE_NAME[ROLES[k]] = k;
  const PWD_METHOD = '28c10230-6103-485e-b985-444c60001490'; // every user's password method has this ID
  const PHONE_IDS = { mobile: '3179e48a-750b-4051-897c-87b9720928f7', alternateMobile: 'b6332ec1-7057-4abe-9331-3d72feddfe41', office: 'e37fc753-ff3b-4958-9484-eaa9425c82bc' };
  const GRAPH_APP = '00000003-0000-0000-c000-000000000000'; // Microsoft Graph's app ID
  const GRAPH_SP = guid('sp:microsoft-graph');
  const CLIENTS = [['browser', 'Browser'], ['mobileAppsAndDesktopClients', 'Mobile apps and desktop clients'], ['exchangeActiveSync', 'Exchange ActiveSync clients'], ['other', 'Other clients']];
  const CLIENT_NAME = { all: 'Any client app' }; for (const [k, v] of CLIENTS) CLIENT_NAME[k] = v;
  // clientAppUsed in the sign-in logs -> the client app type Conditional Access sees
  const CLIENT_OF = { 'browser': 'browser', 'mobile apps and desktop clients': 'mobileAppsAndDesktopClients', 'exchange activesync': 'exchangeActiveSync', 'imap4': 'other', 'pop3': 'other', 'authenticated smtp': 'other', 'other clients': 'other' };
  const LEGACY = ['exchangeActiveSync', 'other'];
  const STATES = { enabled: 'On', disabled: 'Off', enabledForReportingButNotEnforced: 'Report-only' };
  const CONTROLS = { block: 'Block access', mfa: 'Require multifactor authentication', compliantDevice: 'Require device to be marked as compliant', domainJoinedDevice: 'Require Microsoft Entra hybrid joined device', passwordChange: 'Require password change' };
  const CONSENT = { none: 'Do not allow user consent', low: 'Allow user consent for apps from verified publishers, for selected permissions', legacy: 'Allow user consent for apps' };
  const CONSENT_POLICY = { low: 'ManagePermissionGrantsForSelf.microsoft-user-default-low', legacy: 'ManagePermissionGrantsForSelf.microsoft-user-default-legacy' };
  const ERRORS = {
    0: '', 50126: 'Error validating credentials due to invalid username or password.', 500121: 'Authentication failed during strong authentication request.',
    50074: 'Strong Authentication is required.', 53003: 'Access has been blocked by Conditional Access policies. The access policy does not allow token issuance.',
    50057: 'The user account is disabled.', 50053: 'Account is locked because user tried to sign in too many times with an incorrect user ID or password.',
  };
  const OFFICE_IP = '198.51.100.12', OFFICE_LOC = 'Mochi Town, US';
  const DEVICES = ['iPhone 14', 'Pixel 8', 'Galaxy S23', 'iPhone 13', 'Pixel 7a', 'iPhone 15', 'Galaxy A54'];
  // Cloud-only accounts. Microsoft's advice: admins use a separate admin account, and every tenant keeps two-ish
  // "break-glass" emergency accounts that every Conditional Access policy leaves out, so a bad policy can't lock everyone out.
  const CLOUD = [
    { sam: 'it-admin', display: 'Mochi IT Admin', given: 'Mochi', surname: 'IT Admin', title: 'Admin account (use only for admin work)', dept: 'IT', roles: ['Global Administrator'] },
    { sam: 'breakglass', display: 'Break Glass (emergency access)', given: 'Break', surname: 'Glass', title: 'Emergency access account: only when nothing else works', dept: 'IT', roles: ['Global Administrator'] },
  ];
  const SYNC_ROLES = { kbyteworth: ['Security Administrator'] };
  const ADMIN_ROLE_IDS = Object.values(ROLES);

  // ---------------- users ----------------
  function cloudUser(o) {
    const sam = lc(o.sam);
    return { sam, id: guid('user:' + sam), upn: sam + '@' + DOMAIN, display: o.display || o.name, given: o.given || '', surname: o.surname || '', title: o.title || '', dept: o.dept || '',
      phone: o.phone || '', enabled: !!o.enabled, synced: true, roles: SYNC_ROLES[sam] || [], created: o.created || 0, onprem: o.upn || '' };
  }
  function users(w) {
    ensure(w);
    const out = w.objects.filter(o => o.type === 'user' && o.company === 'Mochi Co.').map(cloudUser);
    for (const c of CLOUD) out.push({ sam: c.sam, id: guid('user:' + c.sam), upn: c.sam + '@' + DOMAIN, display: c.display, given: c.given, surname: c.surname, title: c.title, dept: c.dept,
      phone: '', enabled: true, synced: false, roles: c.roles, created: w.entra.created, onprem: '' });
    return out;
  }
  // By sam, UPN or object ID.
  function user(w, key) {
    const k = lc(key && typeof key === 'object' ? (key.Id || key.UserPrincipalName || key.sam) : key);
    if (!k) return null;
    return users(w).find(u => u.sam === k || lc(u.upn) === k || u.id === k) || null;
  }
  const roleIds = u => (u.roles || []).map(r => ROLES[r]).filter(Boolean);
  const isAdmin = u => roleIds(u).length > 0;
  const BG = () => guid('user:breakglass');
  const dname = (w, sam) => { const u = user(w, sam); return u ? u.display : sam; };

  // ---------------- per-user state: sign-in methods, re-register, sessions ----------------
  function defaultMethods(w, sam) {
    const c = w.entra.created, h = parseInt(hex8('dev:' + sam).slice(0, 4), 16);
    const m = [{ id: PWD_METHOD, type: 'password', created: c }];
    if (sam === 'breakglass') m.push({ id: guid('fido:' + sam), type: 'fido2', name: 'YubiKey 5C NFC (kept in the office safe)', created: c + DAY });
    else {
      if (sam === 'it-admin') m.push({ id: guid('fido:' + sam), type: 'fido2', name: 'YubiKey 5 NFC', created: c + DAY });
      m.push({ id: guid('ma:' + sam), type: 'authenticator', name: DEVICES[h % DEVICES.length], created: Date.now() - (40 + h % 300) * DAY });
    }
    return m;
  }
  function st(w, sam) {
    ensure(w);
    const k = lc(sam);
    if (!w.entra.u[k]) w.entra.u[k] = { methods: defaultMethods(w, k), rereg: false, revokedAt: 0 };
    return w.entra.u[k];
  }
  function methodText(m) {
    if (!m) return '';
    return m.type === 'password' ? 'Password' : m.type === 'authenticator' ? `Microsoft Authenticator (${m.name})` : m.type === 'phone' ? `Phone number (${m.phone}, ${m.phoneType})`
      : m.type === 'fido2' ? `Security key (${m.name})` : m.type;
  }
  const METHOD_NAME = { password: 'Password', authenticator: 'Microsoft Authenticator', phone: 'Phone', fido2: 'Passkey (FIDO2)' };
  function methods(w, sam) { return st(w, sam).methods.slice(); }
  const mfaMethods = (w, sam) => methods(w, sam).filter(m => m.type !== 'password');
  function readMethods(w, sam, by) { const u = user(w, sam); if (!u) return null; st(w, u.sam); read(w, 'entra:methods:' + u.sam, by); return methods(w, u.sam); }
  function readUser(w, sam, by) { const u = user(w, sam); if (u) read(w, 'entra:user:' + u.sam, by); return u; }
  function deleteMethod(w, sam, id, by) {
    const u = user(w, sam); if (!u) return { error: 'User not found.' };
    const s = st(w, u.sam), m = s.methods.find(x => x.id === id);
    if (!m) return { error: 'That method isn\'t registered for this user any more.' };
    if (m.type === 'password') return { error: 'The password method can\'t be deleted. To change it, reset the password instead.' };
    s.methods = s.methods.filter(x => x !== m);
    stamp(w, 'entra:user:' + u.sam + ':method', 'delete', by, methodText(m));
    audit(w, { svc: 'Authentication Methods', cat: 'UserManagement', act: 'Admin deleted security info', by: ME, target: u.upn, detail: methodText(m) });
    return { ok: true, m };
  }
  // Phone numbers like +1 5550199. One of each phone type at most, like the real thing.
  function normPhone(p) {
    const d = String(p == null ? '' : p).replace(/[^\d+]/g, '');
    const m = d.match(/^\+?(\d{1,3})?(\d{7,10})$/);
    if (!m) return '';
    const cc = m[1] && d.startsWith('+') ? m[1] : '1';
    const num = d.startsWith('+') ? m[2] : (m[1] || '') + m[2];
    return `+${cc} ${num.replace(/^1(?=\d{10}$)/, '')}`;
  }
  function addPhone(w, sam, phone, type, by) {
    const u = user(w, sam); if (!u) return { error: 'User not found.' };
    type = type || 'mobile';
    if (!PHONE_IDS[type]) return { error: 'Phone type must be mobile, alternateMobile or office.' };
    const p = normPhone(phone);
    if (!p) return { error: 'Type a phone number, like +1 5550124.' };
    const s = st(w, u.sam);
    if (s.methods.some(m => m.type === 'phone' && m.phoneType === type)) return { error: `${u.display} already has a ${type} phone method. Delete it first to change it.` };
    const m = { id: PHONE_IDS[type], type: 'phone', phone: p, phoneType: type, created: Date.now() };
    s.methods.push(m);
    stamp(w, 'entra:user:' + u.sam + ':method', 'create', by, methodText(m));
    audit(w, { svc: 'Authentication Methods', cat: 'UserManagement', act: 'Admin registered security info', by: ME, target: u.upn, detail: methodText(m) });
    return { ok: true, m };
  }
  function requireReregister(w, sam, by) {
    const u = user(w, sam); if (!u) return { error: 'User not found.' };
    const s = st(w, u.sam); s.rereg = true;
    stamp(w, 'entra:user:' + u.sam + ':mfa', 'set', by, 'Require re-register MFA');
    audit(w, { svc: 'Core Directory', cat: 'UserManagement', act: 'Update user', by: ME, target: u.upn, detail: 'Require re-register multifactor authentication' });
    return { ok: true };
  }
  // Revoke sessions: every refresh token the user has (on every phone, PC and app) stops working. They have to sign in again.
  function revokeSessions(w, sam, by) {
    const u = user(w, sam); if (!u) return { error: 'User not found.' };
    st(w, u.sam).revokedAt = Date.now();
    stamp(w, 'entra:user:' + u.sam + ':sessions', 'revoke', by);
    audit(w, { svc: 'Core Directory', cat: 'UserManagement', act: 'Invalidate all refresh tokens for user', by: ME, target: u.upn, detail: '' });
    return { ok: true };
  }
  const revokedSince = (w, sam, t) => st(w, sam).revokedAt >= (t || 0) && st(w, sam).revokedAt > 0;
  // A temporary password, like the admin center makes: the user picks their own at next sign-in.
  function tempPassword(w, sam) {
    const S = ['ba', 'ko', 'mi', 'ru', 'te', 'zo', 'la', 'pe', 'du', 'fi', 'no', 'sa', 'vu', 'ki'];
    for (let n = 0; n < 50; n++) {
      let p = '';
      while (p.length < 6) p += S[Math.floor(Math.random() * S.length)];
      p = p[0].toUpperCase() + p.slice(1) + String(1000 + Math.floor(Math.random() * 9000)) + '!' + S[Math.floor(Math.random() * S.length)].toUpperCase() + S[Math.floor(Math.random() * S.length)] + S[Math.floor(Math.random() * S.length)];
      if (!A.passwordProblem(p, sam, w)) return p;
    }
    return 'Mochi-Temp-4827!Kz';
  }
  // Synced users: written back to AD (password writeback). Cloud-only users: changed in the cloud.
  function resetPassword(w, sam, by) {
    const u = user(w, sam); if (!u) return { error: 'User not found.' };
    const pwd = tempPassword(w, u.sam);
    if (u.synced) {
      const o = A.user(w, u.sam);
      if (!o) return { error: 'This user isn\'t in on-premises AD any more.' };
      try { A.setPassword(w, o, pwd, { mustChange: true }, by || 'gui'); } catch (e) { return { error: e.message + (e.hint ? ' ' + e.hint : '') }; }
      audit(w, { svc: 'Self-service Password Management', cat: 'UserManagement', act: 'Reset password (by admin)', by: ME, target: u.upn, detail: 'Written back to on-premises AD (password writeback)' });
    } else {
      st(w, u.sam).pwdSet = Date.now();
      stamp(w, 'entra:user:' + u.sam + ':pwd', 'resetpwd', by);
      audit(w, { svc: 'Core Directory', cat: 'UserManagement', act: 'Reset user password', by: ME, target: u.upn, detail: '' });
    }
    return { ok: true, pwd };
  }

  // ---------------- Conditional Access ----------------
  const arr = v => v == null ? [] : Array.isArray(v) ? v.flat(Infinity).map(x => String(x)) : [String(v)];
  function addPolicyRaw(w, p) {
    const now = Date.now();
    const pol = { id: p.id || guid('ca:' + p.name + ':' + (w.entra.next++)), name: p.name, state: p.state || 'enabled',
      users: { include: arr(p.users && p.users.include), exclude: arr(p.users && p.users.exclude), includeRoles: arr(p.users && p.users.includeRoles), excludeRoles: arr(p.users && p.users.excludeRoles) },
      apps: { include: arr((p.apps && p.apps.include) || ['All']) }, clientAppTypes: arr(p.clientAppTypes && p.clientAppTypes.length ? p.clientAppTypes : ['all']),
      grant: { op: (p.grant && p.grant.op) || 'OR', controls: arr(p.grant && p.grant.controls) }, created: p.created || now, modified: p.modified || p.created || now };
    w.entra.ca.push(pol); w.entra.names['ca:' + pol.id] = pol.name;
    return pol;
  }
  const policies = w => { ensure(w); return w.entra.ca; };
  const policy = (w, id) => policies(w).find(p => p.id === id) || null;
  const policyByName = (w, name) => policies(w).find(p => lc(p.name) === lc(name)) || null;
  function readCA(w, by) { ensure(w); read(w, 'entra:ca', by); return w.entra.ca; }
  const userMatch = (p, u) => {
    const r = roleIds(u), us = p.users;
    const inc = us.include.includes('All') || us.include.includes(u.id) || us.includeRoles.some(x => r.includes(x));
    const exc = us.exclude.includes(u.id) || us.excludeRoles.some(x => r.includes(x));
    return { inc, exc, ok: inc && !exc };
  };
  const clientMatch = (p, ct) => !p.clientAppTypes.length || p.clientAppTypes.includes('all') || p.clientAppTypes.includes(ct) || (ct === 'exchangeActiveSync' && p.clientAppTypes.includes('easSupported'));
  const appMatch = p => p.apps.include.includes('All') || p.apps.include.includes('Office365');
  // What Conditional Access does to a sign-in by this user from this kind of client app.
  // Old (legacy) clients can't do MFA, so a policy that requires MFA blocks them too.
  function evaluate(w, who, ct) {
    const u = typeof who === 'object' && who && who.id ? who : user(w, who);
    const rows = [];
    if (!u) return { user: null, ct, rows, blocked: false, mfa: false, reportBlocked: false, applied: [] };
    for (const p of policies(w)) {
      const um = userMatch(p, u);
      let why = '';
      if (p.state === 'disabled') why = 'Policy is Off';
      else if (!um.inc) why = 'User isn\'t included';
      else if (um.exc) why = 'User is excluded';
      else if (!appMatch(p)) why = 'App isn\'t included';
      else if (!clientMatch(p, ct)) why = 'Client app isn\'t included';
      const block = p.grant.controls.includes('block');
      const result = block ? 'block' : LEGACY.includes(ct) ? 'block' : 'mfa';
      rows.push({ p, applies: !why, why, result, reportOnly: p.state === 'enabledForReportingButNotEnforced', legacyMfa: !block && LEGACY.includes(ct) });
    }
    const on = rows.filter(r => r.applies && !r.reportOnly);
    return { user: u, ct, rows, blocked: on.some(r => r.result === 'block'), mfa: on.some(r => r.result === 'mfa'), reportBlocked: rows.some(r => r.applies && r.reportOnly && r.result === 'block'), applied: on };
  }
  function whatIf(w, sam, ct, by) { ensure(w); read(w, 'entra:ca', by); return evaluate(w, sam, ct); }
  const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  // spec: { id?, name, state, users: { include, exclude, includeRoles, excludeRoles }, apps: { include }, clientAppTypes, grant: { op, controls } }
  function checkPolicy(w, spec) {
    const name = String(spec.name || '').trim();
    if (!name) return 'Give the policy a name.';
    if (!STATES[spec.state]) return `State must be enabled, disabled or enabledForReportingButNotEnforced (not '${spec.state}').`;
    const us = spec.users || {}, all = users(w), ids = new Set(all.map(u => u.id));
    const inc = arr(us.include), exc = arr(us.exclude), ir = arr(us.includeRoles), er = arr(us.excludeRoles);
    if (!inc.length && !ir.length) return 'Pick who the policy is for (Users > Include).';
    const badU = inc.concat(exc).filter(x => !(x === 'All' || x === 'None' || x === 'GuestsOrExternalUsers' || ids.has(lc(x))));
    if (badU.length) return { code: 1037, msg: '1037: The policy contains invalid user ids.', hint: `'${badU[0]}' isn't a user object ID. Conditional Access wants IDs (GUIDs), not names: (Get-MgUser -UserId ${/@/.test(badU[0]) ? badU[0] : 'name@' + DOMAIN}).Id` };
    if (exc.includes('All')) return 'Exclude can\'t be All users.';
    const badR = ir.concat(er).filter(x => !ROLE_NAME[lc(x)]);
    if (badR.length) return `'${badR[0]}' isn't a directory role template ID.`;
    const apps = arr(spec.apps && spec.apps.include);
    if (!apps.length) return 'Pick the target resources (All resources).';
    if (apps.some(a => !['All', 'Office365', 'None'].includes(a))) return 'At Mochi Co. policies cover All resources (includeApplications = \'All\').';
    const ct = arr(spec.clientAppTypes);
    const okCt = ['all', 'browser', 'mobileAppsAndDesktopClients', 'exchangeActiveSync', 'easSupported', 'other'];
    const badC = ct.filter(c => !okCt.includes(c));
    if (badC.length) return `'${badC[0]}' isn't a client app type. Use: all, browser, mobileAppsAndDesktopClients, exchangeActiveSync, other.`;
    const ctl = arr(spec.grant && spec.grant.controls);
    if (!ctl.length) return 'Pick a grant control: Block access, or Grant access with Require multifactor authentication.';
    const badG = ctl.filter(c => !CONTROLS[c]);
    if (badG.length) return `'${badG[0]}' isn't a built-in grant control. Use block or mfa.`;
    if (ctl.includes('block') && ctl.length > 1) return 'Block can\'t be combined with other grant controls.';
    return '';
  }
  function norm(spec) {
    return { name: String(spec.name || '').trim(), state: spec.state, users: { include: arr(spec.users.include).map(x => ID_RE.test(lc(x)) ? lc(x) : x), exclude: arr(spec.users.exclude).map(x => ID_RE.test(lc(x)) ? lc(x) : x), includeRoles: arr(spec.users.includeRoles).map(lc), excludeRoles: arr(spec.users.excludeRoles).map(lc) },
      apps: { include: arr(spec.apps.include) }, clientAppTypes: arr(spec.clientAppTypes).length ? arr(spec.clientAppTypes) : ['all'], grant: { op: (spec.grant && spec.grant.op) || 'OR', controls: arr(spec.grant.controls) } };
  }
  function describeChange(a, b) {
    const ch = [];
    if (a.name !== b.name) ch.push(`name "${a.name}" -> "${b.name}"`);
    if (a.state !== b.state) ch.push(`state ${STATES[a.state]} -> ${STATES[b.state]}`);
    if (JSON.stringify(a.users) !== JSON.stringify(b.users)) ch.push('users');
    if (JSON.stringify(a.clientAppTypes) !== JSON.stringify(b.clientAppTypes)) ch.push('client apps');
    if (JSON.stringify(a.grant.controls) !== JSON.stringify(b.grant.controls)) ch.push('grant');
    if (JSON.stringify(a.apps) !== JSON.stringify(b.apps)) ch.push('target resources');
    return ch.join(', ');
  }
  function savePolicy(w, spec, by) {
    ensure(w);
    const err = checkPolicy(w, spec);
    if (err) return typeof err === 'string' ? { error: err } : { error: err.msg, hint: err.hint, code: err.code };
    const n = norm(spec);
    if (spec.id) {
      const p = policy(w, spec.id); if (!p) return { error: 'That policy doesn\'t exist any more.' };
      const d = describeChange(p, n);
      if (!d) return { ok: true, p, same: true };
      Object.assign(p, n, { modified: Date.now() }); w.entra.names['ca:' + p.id] = p.name;
      stamp(w, 'ca:' + p.id, 'set', by, d);
      audit(w, { svc: 'Conditional Access', cat: 'Policy', act: 'Update conditional access policy', by: ME, target: p.name, detail: d });
      return { ok: true, p };
    }
    if (policyByName(w, n.name)) return { error: `There's already a policy called "${n.name}". Pick another name.` };
    const p = addPolicyRaw(w, n);
    stamp(w, 'ca:' + p.id, 'create', by, STATES[p.state]);
    audit(w, { svc: 'Conditional Access', cat: 'Policy', act: 'Add conditional access policy', by: ME, target: p.name, detail: 'State: ' + STATES[p.state] });
    return { ok: true, p, created: true };
  }
  function setPolicyState(w, id, state, by) { const p = policy(w, id); if (!p) return { error: 'Policy not found.' }; return savePolicy(w, Object.assign(JSON.parse(JSON.stringify(p)), { id, state }), by); }
  function deletePolicy(w, id, by) {
    const p = policy(w, id); if (!p) return { error: 'Policy not found.' };
    w.entra.ca = w.entra.ca.filter(x => x !== p);
    stamp(w, 'ca:' + p.id, 'delete', by, p.name);
    audit(w, { svc: 'Conditional Access', cat: 'Policy', act: 'Delete conditional access policy', by: ME, target: p.name, detail: '' });
    return { ok: true };
  }
  // A plain-words summary of a policy, for the list and the change log.
  function policySummary(w, p) {
    const us = p.users, all = users(w), nm = id => { const u = all.find(x => x.id === id); return u ? u.display : id; };
    const who = us.include.includes('All') ? 'All users' : us.include.includes('None') ? 'Nobody' : [...us.include.map(nm), ...us.includeRoles.map(r => ROLE_NAME[r] || r)].join(', ');
    const ex = [...us.exclude.map(nm), ...us.excludeRoles.map(r => ROLE_NAME[r] || r)];
    const ct = p.clientAppTypes.includes('all') ? 'any client app' : p.clientAppTypes.map(c => CLIENT_NAME[c] || c).join(', ');
    const g = p.grant.controls.includes('block') ? 'Block access' : 'Require ' + p.grant.controls.map(c => c === 'mfa' ? 'MFA' : CONTROLS[c] || c).join(' or ');
    return { who, ex, ct, g };
  }

  // ---------------- sign-in logs ----------------
  function addSignin(w, s) {
    ensure(w);
    const u = user(w, s.sam) || { sam: s.sam, id: guid('user:' + s.sam), upn: s.upn || s.sam + '@' + DOMAIN, display: s.name || s.sam, roles: [] };
    const t = s.t || Date.now() - (s.ago || 0);
    const code = s.code || 0;
    const ct = CLIENT_OF[lc(s.client)] || 'other';
    let ca = s.ca, pol = s.pol;
    if (!ca) {
      if ([50126, 50053, 50057].includes(code)) { ca = 'notApplied'; pol = []; } // the password was wrong: Conditional Access never ran
      else {
        const ev = evaluate(w, u, ct);
        pol = ev.rows.filter(r => r.applies).map(r => [r.p.name, r.reportOnly ? (r.result === 'block' ? 'Report-only: Failure' : 'Report-only: Success') : code === 53003 || code === 500121 ? 'Failure' : 'Success']);
        ca = !ev.applied.length ? 'notApplied' : code === 53003 || code === 500121 ? 'failure' : 'success';
      }
    }
    const si = { id: guid('si:' + t + ':' + u.sam + ':' + (w.entra.next++)), t, sam: u.sam, upn: u.upn, name: u.display, app: s.app || 'OfficeHome', client: s.client || 'Browser', ct,
      ip: s.ip || OFFICE_IP, loc: s.loc || OFFICE_LOC, os: s.os || 'Windows 10', browser: s.browser || (ct === 'browser' ? 'Edge 131.0' : ''), device: s.device || '',
      code, status: code === 0 ? 'Success' : code === 50074 ? 'Interrupted' : 'Failure', inter: s.inter !== false,
      auth: s.auth || (code === 0 && (pol || []).some(p => p[1] === 'Success') && !LEGACY.includes(ct) ? 'Multifactor authentication' : 'Single-factor authentication'),
      mfa: s.mfa || '', ca, pol: pol || [], ua: s.ua || '', note: s.note || '' };
    w.entra.signins.push(si);
    return si;
  }
  const signins = w => { ensure(w); return w.entra.signins.slice().sort((a, b) => b.t - a.t); };
  function readSignins(w, by) { ensure(w); read(w, 'entra:signins', by); return signins(w); }

  // ---------------- audit logs ----------------
  function audit(w, a) {
    ensure(w);
    w.entra.audit.push({ id: guid('audit:' + (w.entra.next++) + ':' + a.act), t: a.t || Date.now() - (a.ago || 0), svc: a.svc || 'Core Directory', cat: a.cat || 'UserManagement', act: a.act, by: a.by || ME, target: a.target || '', detail: a.detail || '', result: 'success' });
  }
  const audits = w => { ensure(w); return w.entra.audit.slice().sort((a, b) => b.t - a.t); };
  function readAudit(w, by) { ensure(w); read(w, 'entra:audit', by); return audits(w); }

  // ---------------- enterprise apps, permission grants, consent ----------------
  function addApp(w, a) {
    ensure(w);
    const x = { id: a.id || guid('sp:' + a.name), appId: a.appId || guid('app:' + a.name), name: a.name, publisher: a.publisher, verified: !!a.verified, home: a.home || '', created: a.created || Date.now() - (a.ago || 0),
      enabled: a.enabled !== false, color: a.color || '#0f6cbd', about: a.about || '' };
    w.entra.apps = w.entra.apps.filter(p => p.id !== x.id); w.entra.apps.push(x); w.entra.names['entapp:' + x.id] = x.name;
    return x;
  }
  function addGrant(w, g) {
    ensure(w);
    const x = { id: g.id || b64id('grant:' + g.app + ':' + (g.sam || 'all'), 43), app: g.app, consentType: g.sam ? 'Principal' : 'AllPrincipals', sam: g.sam ? lc(g.sam) : null, scope: g.scope, created: g.created || Date.now() - (g.ago || 0) };
    w.entra.grants = w.entra.grants.filter(p => p.id !== x.id); w.entra.grants.push(x);
    const a = app(w, g.app); w.entra.names['grant:' + x.id] = `${a ? a.name : 'an app'}|${x.sam ? dname(w, x.sam) : 'everyone (admin consent)'}|${x.scope}`;
    return x;
  }
  const apps = w => { ensure(w); return w.entra.apps.slice().sort((a, b) => a.name.localeCompare(b.name)); };
  const app = (w, id) => (w.entra ? w.entra.apps.find(a => a.id === id) : null) || null;
  const appByName = (w, n) => apps(w).find(a => lc(a.name) === lc(n)) || null;
  const grants = (w, appId) => { ensure(w); return w.entra.grants.filter(g => !appId || g.app === appId); };
  function readApps(w, by) { ensure(w); read(w, 'entra:apps', by); return apps(w); }
  function setAppEnabled(w, id, on, by) {
    const a = app(w, id); if (!a) return { error: 'App not found.' };
    if (a.enabled === !!on) return { ok: true, same: true };
    a.enabled = !!on;
    stamp(w, 'entapp:' + a.id, 'set', by, on ? 'Enabled' : 'Disabled');
    audit(w, { svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Update service principal', by: ME, target: a.name, detail: `AccountEnabled: ${!on} -> ${!!on}` });
    return { ok: true };
  }
  // Deleting the service principal removes its permission grants too.
  function deleteApp(w, id, by) {
    const a = app(w, id); if (!a) return { error: 'App not found.' };
    w.entra.apps = w.entra.apps.filter(x => x !== a);
    w.entra.grants = w.entra.grants.filter(g => g.app !== a.id);
    stamp(w, 'entapp:' + a.id, 'delete', by, a.name);
    audit(w, { svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Remove service principal', by: ME, target: a.name, detail: '' });
    return { ok: true };
  }
  function revokeGrant(w, gid, by) {
    const g = grants(w).find(x => x.id === gid); if (!g) return { error: 'That permission grant doesn\'t exist any more.' };
    w.entra.grants = w.entra.grants.filter(x => x !== g);
    const a = app(w, g.app);
    stamp(w, 'grant:' + g.id, 'delete', by, w.entra.names['grant:' + g.id] || '');
    audit(w, { svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Remove delegated permission grant', by: ME, target: a ? a.name : g.app, detail: `${g.sam ? dname(w, g.sam) + ': ' : ''}${g.scope}` });
    return { ok: true };
  }
  // Can this app still reach anyone's data? (it exists, it's enabled, and somebody gave it permissions)
  const appHasAccess = (w, id) => { const a = app(w, id); return !!a && a.enabled && grants(w, id).length > 0; };
  const consent = w => { ensure(w); return w.entra.consent; };
  function setConsent(w, c, by) {
    ensure(w);
    const cur = w.entra.consent, nu = c.user && CONSENT[c.user] ? c.user : cur.user, ar = c.adminRequests === undefined ? cur.adminRequests : !!c.adminRequests;
    const ch = [];
    if (nu !== cur.user) ch.push(CONSENT[nu]);
    if (ar !== cur.adminRequests) ch.push(`Users can request admin consent: ${ar ? 'Yes' : 'No'}`);
    if (!ch.length) return { ok: true, same: true };
    cur.user = nu; cur.adminRequests = ar;
    stamp(w, 'entra:consent', 'set', by, ch.join('; '));
    audit(w, { svc: 'Core Directory', cat: 'Policy', act: 'Update authorization policy', by: ME, target: 'Authorization Policy', detail: ch.join('; ') });
    return { ok: true };
  }
  function readConsent(w, by) { ensure(w); read(w, 'entra:apps', by); return w.entra.consent; }

  // ---------------- the starting tenant ----------------
  function seed(w) {
    const now = Date.now();
    w.entra = { v: 1, created: now - 420 * DAY, u: {}, signins: [], ca: [], apps: [], grants: [], consent: { user: 'legacy', adminRequests: false }, audit: [], names: {}, next: 1 };
    const bg = BG();
    addPolicyRaw(w, { id: guid('ca:mfa-all'), name: 'Require MFA for all users', state: 'enabled', users: { include: ['All'], exclude: [bg] },
      clientAppTypes: ['browser', 'mobileAppsAndDesktopClients'], grant: { controls: ['mfa'] }, created: now - 400 * DAY, modified: now - 400 * DAY });
    addPolicyRaw(w, { id: guid('ca:mfa-admins'), name: 'Require MFA for admins', state: 'enabled', users: { includeRoles: ADMIN_ROLE_IDS, exclude: [bg] },
      clientAppTypes: ['all'], grant: { controls: ['mfa'] }, created: now - 400 * DAY, modified: now - 400 * DAY });
    const pos = addApp(w, { name: 'Mochi POS', publisher: 'Mochi POS Inc.', verified: true, home: 'https://mochi-pos.example', ago: 380 * DAY, color: '#d9480f', about: 'The tills at the front counter. Staff sign in to it with their Mochi Co. account.' });
    const routes = addApp(w, { name: 'Delivery Routes', publisher: 'RouteRunner Ltd.', verified: true, home: 'https://routerunner.example', ago: 300 * DAY, color: '#2b8a3e', about: 'Plans the delivery drivers\' routes and reads their work calendars.' });
    addGrant(w, { app: pos.id, scope: 'User.Read', ago: 380 * DAY });
    addGrant(w, { app: routes.id, scope: 'User.Read Calendars.Read', ago: 300 * DAY });
    // An ordinary couple of days of sign-ins.
    const S = [[25, 'kbyteworth', 'OfficeHome', 'Browser', 'Windows 11', 'Previously satisfied'], [70, 'mwhiskers', 'Microsoft Teams', 'Mobile Apps and Desktop clients', 'Windows 10', 'Previously satisfied'],
      [130, 'llatte', 'OfficeHome', 'Browser', 'Windows 10', 'Mobile app notification'], [190, 'dbao', 'Microsoft Office', 'Mobile Apps and Desktop clients', 'Windows 10', 'Previously satisfied'],
      [300, 'bhoneypaw', 'Microsoft Teams', 'Mobile Apps and Desktop clients', 'iOS 17', 'Mobile app notification', '198.51.100.60'], [420, 'mmallow', 'Outlook Mobile', 'Mobile Apps and Desktop clients', 'iOS 17', 'Previously satisfied', '198.51.100.60'],
      [1200, 'jjellybean', 'OfficeHome', 'Browser', 'Windows 10', 'Mobile app notification'], [1560, 'pribbitson', 'Microsoft Teams', 'Mobile Apps and Desktop clients', 'Windows 10', 'Mobile app notification'],
      [1800, 'snibbles', 'OfficeHome', 'Browser', 'Windows 10', 'Mobile app notification'], [2640, 'zsprinkle', 'Outlook Mobile', 'Mobile Apps and Desktop clients', 'Android 14', 'Previously satisfied', '198.51.100.61'],
      [2820, 'ttaro', 'OfficeHome', 'Browser', 'Windows 10', 'Mobile app notification'], [2900, 'hnutmeg', 'OfficeHome', 'Browser', 'Windows 10', 'Mobile app notification']];
    for (const [m, sam, ap, client, os, mfa, ip] of S) addSignin(w, { ago: m * MIN, sam, app: ap, client, os, mfa, ip, loc: ip ? 'Mochi Town, US (mobile network)' : OFFICE_LOC });
    audit(w, { ago: 400 * DAY, svc: 'Conditional Access', cat: 'Policy', act: 'Add conditional access policy', by: 'kbyteworth@' + DOMAIN, target: 'Require MFA for all users', detail: 'State: On' });
    audit(w, { ago: 400 * DAY, svc: 'Conditional Access', cat: 'Policy', act: 'Add conditional access policy', by: 'kbyteworth@' + DOMAIN, target: 'Require MFA for admins', detail: 'State: On' });
    audit(w, { ago: 380 * DAY, svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Consent to application', by: 'kbyteworth@' + DOMAIN, target: 'Mochi POS', detail: 'Admin consent for everyone: User.Read' });
    audit(w, { ago: 300 * DAY, svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Consent to application', by: 'kbyteworth@' + DOMAIN, target: 'Delivery Routes', detail: 'Admin consent for everyone: User.Read Calendars.Read' });
    return w;
  }
  function ensure(w) {
    if (w && w.objects && !w.entra) seed(w);
    return w;
  }

  // ---------------- change log names and ticket notes ----------------
  function label(w, id) {
    let m;
    const s = String(id);
    if (!/^(entra:|ca:|entapp:|grant:)/.test(s)) return null;
    const E = w && w.entra ? w.entra : { names: {} };
    if ((m = s.match(/^entra:methods:(.+)$/))) return `${dname(w, m[1])}'s authentication methods`;
    if ((m = s.match(/^entra:user:([^:]+):(method|mfa|sessions|pwd)$/))) return `${dname(w, m[1])}'s ${{ method: 'sign-in methods', mfa: 'MFA registration', sessions: 'sign-in sessions', pwd: 'cloud password' }[m[2]]}`;
    if ((m = s.match(/^entra:user:([^:]+)$/))) return `${dname(w, m[1])} in Entra ID`;
    if (s === 'entra:ca') return 'the Conditional Access policies';
    if (s === 'entra:apps') return 'Enterprise applications in Entra ID';
    if (s === 'entra:consent') return 'the user consent settings';
    if (s === 'entra:signins') return 'the Entra sign-in logs';
    if (s === 'entra:audit') return 'the Entra audit logs';
    if ((m = s.match(/^ca:(.+)$/))) return `the Conditional Access policy "${E.names[s] || 'a policy'}"`;
    if ((m = s.match(/^entapp:(.+)$/))) return `the enterprise app "${E.names[s] || 'an app'}"`;
    if ((m = s.match(/^grant:(.+)$/))) return `permissions given to "${(E.names[s] || 'an app').split('|')[0]}"`;
    return null;
  }
  function note(w, e) {
    const s = String(e.id);
    if (!/^(entra:|ca:|entapp:|grant:)/.test(s)) return null;
    const E = w && w.entra ? w.entra : { names: {} };
    let m;
    if ((m = s.match(/^entra:user:([^:]+):method$/))) return e.op === 'delete' ? `Deleted ${e.d} from ${dname(w, m[1])}'s sign-in methods in Entra ID.` : `Added ${e.d} to ${dname(w, m[1])}'s sign-in methods.`;
    if ((m = s.match(/^entra:user:([^:]+):mfa$/))) return `Made ${dname(w, m[1])} register for MFA again at the next sign-in.`;
    if ((m = s.match(/^entra:user:([^:]+):sessions$/))) return `Revoked ${dname(w, m[1])}'s sessions: every device has to sign in again.`;
    if ((m = s.match(/^entra:user:([^:]+):pwd$/))) return `Reset ${dname(w, m[1])}'s cloud password.`;
    if ((m = s.match(/^ca:/))) {
      const n = E.names[s] || 'a policy';
      return e.op === 'create' ? `Created the Conditional Access policy "${n}" (${e.d}).` : e.op === 'delete' ? `Deleted the Conditional Access policy "${n}".` : `Changed the Conditional Access policy "${n}": ${e.d}.`;
    }
    if ((m = s.match(/^entapp:/))) { const n = E.names[s] || 'an app'; return e.op === 'delete' ? `Deleted the enterprise app "${n}" (and every permission it had).` : `${e.d} the enterprise app "${n}" (users can${e.d === 'Disabled' ? '\'t' : ''} sign in to it).`; }
    if ((m = s.match(/^grant:/))) { const [an, who, sc] = String(e.d || E.names[s] || '||').split('|'); return `Revoked the permissions ${who || 'someone'} gave "${an}" (${sc}).`; }
    if (s === 'entra:consent') return `Changed the user consent settings: ${e.d}.`;
    return null;
  }

  // ================================================================
  // Microsoft Graph PowerShell (the Microsoft.Graph module): Connect-MgGraph, then the Mg cmdlets.
  // ================================================================
  const L = window.PS && window.PS.lib;
  if (L) {
    const { def, P, PSError, hide, list, str, isObj } = L;
    const connected = new WeakSet();
    const CONNECT_HINT = "Connect first: Connect-MgGraph -Scopes 'User.ReadWrite.All','Policy.ReadWrite.ConditionalAccess'";
    const conn = ctx => { if (!connected.has(ctx)) throw new PSError('Authentication needed. Please call Connect-MgGraph.', 'AuthenticationError', CONNECT_HINT); return ensure(ctx.w); };
    const notFound = (what, hint) => new PSError(`Resource '${what}' does not exist or one of its queried reference-property objects are not present. Status: 404 (NotFound) ErrorCode: Request_ResourceNotFound`, 'ObjectNotFound', hint);
    const D = t => t ? new Date(t) : null;
    const key = (o, k) => { if (!isObj(o)) return undefined; const f = Object.keys(o).find(x => lc(x) === lc(k)); return f === undefined ? undefined : o[f]; };
    const idOf = v => isObj(v) ? str(key(v, 'Id') || '') : str(v);
    function psUser(w, v, pname) {
      if (v == null || v === '') throw new PSError(`Cannot validate argument on parameter '${pname || 'UserId'}'. The argument is null or empty.`, 'InvalidData');
      const s = isObj(v) ? str(key(v, 'Id') || key(v, 'UserPrincipalName')) : str(v);
      const k = lc(s), u = users(w).find(x => x.id === k || lc(x.upn) === k);
      if (u) return u;
      const near = users(w).find(x => x.sam === k || x.sam === k.split('@')[0]);
      throw notFound(s, near ? `In the cloud, users go by their ID or full sign-in name: ${near.upn}` : `Find the right name with: Get-MgUser -All`);
    }

    // OData $filter: prop eq 'value' (also ne, ge, le, gt, lt), startswith(prop,'value'), joined with and.
    const ALIAS = { 'status/errorcode': 'ErrorCode', 'status/failurereason': 'FailureReason', 'location/city': 'Location', 'devicedetail/operatingsystem': 'DeviceDetail', 'conditions/clientapptypes': '' };
    const pathGet = (o, path) => {
      const a = ALIAS[lc(path)]; if (a) return key(o, a);
      let v = o; for (const p of path.split('/')) { v = key(v, p); if (v === undefined) return undefined; } return v;
    };
    function odata(text, sample) {
      const s = str(text).trim();
      if (!s) return () => true;
      const parts = s.split(/\s+and\s+/i);
      const tests = parts.map(p => {
        let m;
        if (/\s+or\s+/i.test(p)) throw new PSError(`Invalid filter clause: ${p.trim()}`, 'InvalidArgument', 'This tenant\'s filters use and, not or. Run two commands instead.');
        if ((m = p.match(/^\s*startswith\(\s*([\w/]+)\s*,\s*'((?:[^']|'')*)'\s*\)\s*$/i))) { const path = m[1], v = lc(m[2].replace(/''/g, "'")); return o => lc(str(pathGet(o, path))).startsWith(v); }
        if ((m = p.match(/^\s*([\w/]+)\s+(eq|ne|ge|le|gt|lt)\s+(.+?)\s*$/i))) {
          const path = m[1], op = lc(m[2]), raw = m[3];
          let v;
          if (/^'((?:[^']|'')*)'$/.test(raw)) v = raw.slice(1, -1).replace(/''/g, "'");
          else if (/^-?\d+(\.\d+)?$/.test(raw)) v = Number(raw);
          else if (/^(true|false)$/i.test(raw)) v = lc(raw) === 'true';
          else if (/^null$/i.test(raw)) v = null;
          else if (/^\d{4}-\d\d-\d\d(T[\d:.]+Z?)?$/.test(raw)) v = new Date(raw);
          else throw new PSError(`Invalid filter clause: ${p.trim()}`, 'InvalidArgument', "Put text values in single quotes: -Filter \"displayName eq 'Hazel Nutmeg'\"");
          if (sample && pathGet(sample, path) === undefined) throw new PSError(`Invalid filter clause: Could not find a property named '${path}'.`, 'InvalidArgument', `Properties here: ${Object.keys(sample).slice(0, 8).join(', ')}`);
          return o => {
            let x = pathGet(o, path);
            if (Array.isArray(x)) return op === 'eq' ? x.some(y => lc(str(y)) === lc(str(v))) : op === 'ne' ? !x.some(y => lc(str(y)) === lc(str(v))) : false;
            let a = x, b = v;
            if (v instanceof Date || x instanceof Date) { a = +new Date(x); b = +new Date(v); }
            else if (typeof v === 'number') { a = Number(x); }
            else if (typeof v === 'boolean') { a = !!x; }
            else if (v === null) return op === 'eq' ? x == null || x === '' : !(x == null || x === '');
            else { a = lc(str(x)); b = lc(str(v)); }
            return op === 'eq' ? a === b : op === 'ne' ? a !== b : op === 'ge' ? a >= b : op === 'le' ? a <= b : op === 'gt' ? a > b : a < b;
          };
        }
        throw new PSError(`Invalid filter clause: ${p.trim()}`, 'InvalidArgument', "Filters look like: -Filter \"displayName eq 'Recipe Sync Pro'\" or -Filter \"startswith(displayName,'Re')\"");
      });
      return o => tests.every(t => t(o));
    }
    function pick(objs, a, all) {
      let out = objs;
      if (a.Filter !== undefined && a.Filter !== null) out = out.filter(odata(a.Filter, out[0] || all));
      if (a.Top !== undefined) out = out.slice(0, Math.max(0, a.Top));
      return out;
    }

    // ---------- views ----------
    function userObj(w, u) {
      const o = { DisplayName: u.display, Id: u.id, Mail: u.upn, UserPrincipalName: u.upn, GivenName: u.given, Surname: u.surname, JobTitle: u.title, Department: u.dept,
        BusinessPhones: u.phone ? [u.phone] : [], AccountEnabled: u.enabled, UserType: 'Member', OnPremisesSyncEnabled: u.synced ? true : null, OnPremisesSamAccountName: u.synced ? u.sam : null,
        OnPremisesUserPrincipalName: u.onprem || null, CreatedDateTime: D(u.created) };
      hide(o, '__type', 'MicrosoftGraphUser'); hide(o, '__table', ['DisplayName', 'Id', 'Mail', 'UserPrincipalName']);
      return o;
    }
    function methodObj(m, sam) {
      const ap = [['@odata.type', '#microsoft.graph.' + { password: 'passwordAuthenticationMethod', authenticator: 'microsoftAuthenticatorAuthenticationMethod', phone: 'phoneAuthenticationMethod', fido2: 'fido2AuthenticationMethod' }[m.type]]];
      if (m.type === 'authenticator' || m.type === 'fido2') ap.push(['displayName', m.name]);
      if (m.type === 'phone') ap.push(['phoneNumber', m.phone], ['phoneType', m.phoneType]);
      ap.push(['createdDateTime', new Date(m.created).toISOString().replace(/\.\d+Z$/, 'Z')]);
      const o = { Id: m.id, AdditionalProperties: '{' + ap.map(([k, v]) => `[${k}, ${v}]`).join(', ') + '}' };
      hide(o, '__type', 'AuthMethod'); hide(o, '__table', ['Id', 'AdditionalProperties']); hide(o, '__user', sam);
      return o;
    }
    function authAppObj(m, sam) {
      const o = { DisplayName: m.name, Id: m.id, DeviceTag: 'SoftwareTokenActivated', PhoneAppVersion: '6.8.21', CreatedDateTime: D(m.created) };
      hide(o, '__type', 'AuthApp'); hide(o, '__table', ['DisplayName', 'Id', 'DeviceTag', 'CreatedDateTime']); hide(o, '__user', sam);
      return o;
    }
    function phoneObj(m, sam) {
      const o = { Id: m.id, PhoneNumber: m.phone, PhoneType: m.phoneType, SmsSignInState: 'notAllowedByPolicy' };
      hide(o, '__type', 'PhoneMethod'); hide(o, '__table', ['Id', 'PhoneNumber', 'PhoneType', 'SmsSignInState']); hide(o, '__user', sam);
      return o;
    }
    function signinObj(s) {
      const o = { CreatedDateTime: D(s.t), UserDisplayName: s.name, UserPrincipalName: s.upn, AppDisplayName: s.app, ClientAppUsed: s.client, IPAddress: s.ip, Location: s.loc,
        Status: s.status, ErrorCode: s.code, FailureReason: s.code ? ERRORS[s.code] || 'Other.' : 'Other.', IsInteractive: s.inter, AuthenticationRequirement: /^Multi/.test(s.auth) ? 'multiFactorAuthentication' : 'singleFactorAuthentication',
        ConditionalAccessStatus: s.ca, AppliedConditionalAccessPolicies: s.pol.map(p => `${p[0]}: ${p[1]}`), DeviceDetail: [s.os, s.browser].filter(Boolean).join(' / '), Id: s.id };
      if (!s.code) o.FailureReason = '';
      hide(o, '__type', 'SignIn'); hide(o, '__table', ['CreatedDateTime', 'UserPrincipalName', 'AppDisplayName', 'ClientAppUsed', 'IPAddress', 'ErrorCode']);
      return o;
    }
    function auditObj(a) {
      const o = { ActivityDateTime: D(a.t), ActivityDisplayName: a.act, Category: a.cat, LoggedByService: a.svc, InitiatedBy: a.by, TargetResources: a.target, Result: a.result, AdditionalDetails: a.detail, Id: a.id };
      hide(o, '__type', 'DirectoryAudit'); hide(o, '__table', ['ActivityDateTime', 'ActivityDisplayName', 'InitiatedBy', 'TargetResources']);
      return o;
    }
    function policyObj(p) {
      const o = { DisplayName: p.name, Id: p.id, State: p.state, CreatedDateTime: D(p.created), ModifiedDateTime: D(p.modified),
        Conditions: { Users: { IncludeUsers: p.users.include.slice(), ExcludeUsers: p.users.exclude.slice(), IncludeRoles: p.users.includeRoles.slice(), ExcludeRoles: p.users.excludeRoles.slice() },
          Applications: { IncludeApplications: p.apps.include.slice() }, ClientAppTypes: p.clientAppTypes.slice() },
        GrantControls: { Operator: p.grant.op, BuiltInControls: p.grant.controls.slice() } };
      hide(o, '__type', 'CAPolicy'); hide(o, '__table', ['DisplayName', 'Id', 'State', 'ModifiedDateTime']);
      return o;
    }
    function spObj(a) {
      const o = { DisplayName: a.name, Id: a.id, AppId: a.appId, AccountEnabled: a.enabled, PublisherName: a.publisher, VerifiedPublisher: { DisplayName: a.verified ? a.publisher : null, VerifiedPublisherId: a.verified ? String(5000000 + parseInt(hex8(a.name).slice(0, 5), 16)) : null },
        Homepage: a.home, ServicePrincipalType: 'Application', AppOwnerOrganizationId: a.verified ? guid('org:' + a.publisher) : guid('org:unknown:' + a.name) };
      hide(o, '__type', 'ServicePrincipal'); hide(o, '__table', ['DisplayName', 'Id', 'AppId', 'AccountEnabled']);
      return o;
    }
    function grantObj(w, g) {
      const u = g.sam ? user(w, g.sam) : null;
      const o = { ClientId: g.app, ConsentType: g.consentType, Id: g.id, PrincipalId: u ? u.id : null, ResourceId: GRAPH_SP, Scope: g.scope };
      hide(o, '__type', 'Grant'); hide(o, '__table', ['ClientId', 'ConsentType', 'Id', 'PrincipalId', 'Scope']);
      return o;
    }
    function authzObj(w) {
      const c = consent(w);
      const o = { Id: 'authorizationPolicy', DisplayName: 'Authorization Policy', Description: 'Used to manage authorization related settings across the company.', AllowInvitesFrom: 'everyone',
        AllowedToUseSspr: true, AllowEmailVerifiedUsersToJoinOrganization: false, BlockMsolPowerShell: false,
        DefaultUserRolePermissions: { PermissionGrantPoliciesAssigned: c.user === 'none' ? [] : [CONSENT_POLICY[c.user]], AllowedToCreateApps: true, AllowedToCreateSecurityGroups: true, AllowedToReadOtherUsers: true } };
      hide(o, '__type', 'AuthorizationPolicy');
      return o;
    }
    const lines = l => ({ __fmt: true, lines: l });

    // ---------- connecting ----------
    def('Connect-MgGraph', { params: { Scopes: P('list', 0), TenantId: P('string'), NoWelcome: P('switch'), UseDeviceCode: P('switch') },
      syn: "Connect-MgGraph [-Scopes <permissions>] [-NoWelcome]", desc: 'Signs in to Microsoft Graph, the API behind Microsoft Entra ID and Microsoft 365. Ask only for the permissions (scopes) you need.',
      ex: ["Connect-MgGraph -Scopes 'User.ReadWrite.All','Policy.ReadWrite.ConditionalAccess'", "Connect-MgGraph -Scopes 'Application.ReadWrite.All','DelegatedPermissionGrant.ReadWrite.All' -NoWelcome"],
      run: (ctx, a) => {
        ensure(ctx.w); connected.add(ctx);
        if (a.TenantId && ![TENANT.id, TENANT.domain].includes(lc(a.TenantId))) throw new PSError(`Tenant '${a.TenantId}' not found. Mochi Co.'s tenant is ${TENANT.domain}.`, 'ObjectNotFound');
        const out = ['(A sign-in window opens. You sign in as ' + ME + ' and tap your security key.)'];
        if (!a.NoWelcome) out.push('Welcome to Microsoft Graph!', '', 'Connected via delegated access using 14d82eec-204b-4c2f-b7e8-296a70dab67e', 'Readme: https://aka.ms/graph/sdk/powershell',
          'SDK Docs: https://aka.ms/graph/sdk/powershell/docs', 'API Docs: https://aka.ms/graph/docs', '', 'NOTE: You can use the -NoWelcome parameter to suppress this message.', '');
        return [lines(out)];
      } });
    def('Disconnect-MgGraph', { params: {}, syn: 'Disconnect-MgGraph', desc: 'Signs out of Microsoft Graph.', ex: ['Disconnect-MgGraph'],
      run: ctx => { connected.delete(ctx); return [lines([`Signed out of ${ME}.`])]; } });
    def('Get-MgContext', { params: {}, syn: 'Get-MgContext', desc: 'Shows who you are signed in to Microsoft Graph as, and with which permissions.', ex: ['Get-MgContext'],
      run: ctx => {
        if (!connected.has(ctx)) return [];
        const o = { ClientId: '14d82eec-204b-4c2f-b7e8-296a70dab67e', TenantId: TENANT.id, Scopes: ['User.ReadWrite.All', 'Policy.ReadWrite.ConditionalAccess', 'Application.ReadWrite.All', 'AuditLog.Read.All'], AuthType: 'Delegated', Account: ME, Environment: 'Global' };
        return [o];
      } });

    // ---------- users ----------
    def('Get-MgUser', { params: { UserId: P('any', 0), Filter: P('string'), Search: P('string'), ConsistencyLevel: P('string'), All: P('switch'), Top: P('int'), Property: P('list'), CountVariable: P('string') },
      syn: "Get-MgUser -UserId <id or name@mochico.onmicrosoft.com>\nGet-MgUser -All\nGet-MgUser -Filter \"displayName eq 'Hazel Nutmeg'\"",
      desc: 'Gets cloud users. Synced users have OnPremisesSyncEnabled = True: edit them in on-premises AD.',
      ex: ['Get-MgUser -UserId hnutmeg@mochico.onmicrosoft.com | Format-List', "Get-MgUser -Filter \"startswith(displayName,'T')\"", 'Get-MgUser -All'],
      run: (ctx, a) => {
        const w = conn(ctx);
        if (a.UserId !== undefined) { const u = psUser(w, a.UserId); read(w, 'entra:user:' + u.sam, 'ps'); return [userObj(w, u)]; }
        let all = users(w).map(u => userObj(w, u));
        if (a.Search !== undefined) {
          if (lc(a.ConsistencyLevel) !== 'eventual') throw new PSError("Request with $search query parameter only works through MSGraph with a special request header: 'ConsistencyLevel: eventual'", 'InvalidArgument', 'Add -ConsistencyLevel eventual');
          const m = str(a.Search).replace(/"/g, '').match(/^(\w+):(.*)$/);
          if (!m) throw new PSError('Invalid search: use -Search \'"displayName:haz"\'', 'InvalidArgument');
          all = all.filter(o => lc(str(key(o, m[1]))).includes(lc(m[2])));
        }
        return pick(all, a);
      } });
    def('Get-MgUserAuthenticationMethod', { params: { UserId: P('any', 0) }, pipe: 'UserId', syn: 'Get-MgUserAuthenticationMethod -UserId <id or name@mochico.onmicrosoft.com>',
      desc: 'Lists every way a user can sign in: password, Microsoft Authenticator, phone numbers, security keys.', ex: ['Get-MgUserAuthenticationMethod -UserId hnutmeg@mochico.onmicrosoft.com'],
      run: (ctx, a) => { const w = conn(ctx), u = psUser(w, a.UserId); return readMethods(w, u.sam, 'ps').map(m => methodObj(m, u.sam)); } });
    def('Get-MgUserAuthenticationMicrosoftAuthenticatorMethod', { params: { UserId: P('any', 0) }, pipe: 'UserId', syn: 'Get-MgUserAuthenticationMicrosoftAuthenticatorMethod -UserId <user>',
      desc: 'Lists the phones a user set up the Microsoft Authenticator app on.', ex: ['Get-MgUserAuthenticationMicrosoftAuthenticatorMethod -UserId hnutmeg@mochico.onmicrosoft.com'],
      run: (ctx, a) => { const w = conn(ctx), u = psUser(w, a.UserId); return readMethods(w, u.sam, 'ps').filter(m => m.type === 'authenticator').map(m => authAppObj(m, u.sam)); } });
    def('Get-MgUserAuthenticationPhoneMethod', { params: { UserId: P('any', 0) }, pipe: 'UserId', syn: 'Get-MgUserAuthenticationPhoneMethod -UserId <user>',
      desc: 'Lists the phone numbers a user can get sign-in codes on.', ex: ['Get-MgUserAuthenticationPhoneMethod -UserId hnutmeg@mochico.onmicrosoft.com'],
      run: (ctx, a) => { const w = conn(ctx), u = psUser(w, a.UserId); return readMethods(w, u.sam, 'ps').filter(m => m.type === 'phone').map(m => phoneObj(m, u.sam)); } });
    function removeMethodCmd(name, param, type, what) {
      def(name, { params: { UserId: P('any'), [param]: P('any', 0), PassThru: P('switch') }, pipe: param,
        syn: `${name} -UserId <user> -${param} <id>`, desc: `Deletes one ${what} from a user. Get the ID from Get-${name.slice(7)}.`,
        ex: [type === 'authenticator' ? "Get-MgUserAuthenticationMicrosoftAuthenticatorMethod -UserId hnutmeg@mochico.onmicrosoft.com | Where-Object DisplayName -eq 'iPhone 12' | Remove-MgUserAuthenticationMicrosoftAuthenticatorMethod"
          : `Remove-MgUserAuthenticationPhoneMethod -UserId hnutmeg@mochico.onmicrosoft.com -PhoneAuthenticationMethodId ${PHONE_IDS.mobile}`],
        run: (ctx, a) => {
          const w = conn(ctx);
          const v = a[param];
          if (v == null || v === '') throw new PSError(`Cannot validate argument on parameter '${param}'. The argument is null or empty.`, 'InvalidData');
          const u = a.UserId !== undefined ? psUser(w, a.UserId) : isObj(v) && v.__user ? user(w, v.__user) : null;
          if (!u) throw new PSError("Cannot validate argument on parameter 'UserId'. The argument is null or empty.", 'InvalidData', 'Add -UserId name@mochico.onmicrosoft.com');
          const id = lc(idOf(v));
          const m = st(w, u.sam).methods.find(x => x.id === id);
          if (!m || m.type !== type) throw notFound(id, `List them first: Get-${type === 'authenticator' ? 'MgUserAuthenticationMicrosoftAuthenticatorMethod' : 'MgUserAuthenticationPhoneMethod'} -UserId ${u.upn}`);
          const r = deleteMethod(w, u.sam, id, 'ps');
          if (r.error) throw new PSError(r.error, 'InvalidOperation');
          return a.PassThru ? [true] : [];
        } });
    }
    removeMethodCmd('Remove-MgUserAuthenticationMicrosoftAuthenticatorMethod', 'MicrosoftAuthenticatorAuthenticationMethodId', 'authenticator', 'Microsoft Authenticator sign-in (one phone)');
    removeMethodCmd('Remove-MgUserAuthenticationPhoneMethod', 'PhoneAuthenticationMethodId', 'phone', 'phone number');
    def('New-MgUserAuthenticationPhoneMethod', { params: { UserId: P('any', 0), PhoneNumber: P('string'), PhoneType: P('string') },
      syn: 'New-MgUserAuthenticationPhoneMethod -UserId <user> -PhoneNumber "+1 5550124" -PhoneType mobile', desc: 'Adds a phone number a user can get sign-in codes on. Only add a number you checked really belongs to them.',
      ex: ['New-MgUserAuthenticationPhoneMethod -UserId hnutmeg@mochico.onmicrosoft.com -PhoneNumber "+1 5550124" -PhoneType mobile'],
      run: (ctx, a) => {
        const w = conn(ctx), u = psUser(w, a.UserId);
        if (!a.PhoneNumber) throw new PSError("Cannot validate argument on parameter 'PhoneNumber'. The argument is null or empty.", 'InvalidData');
        const r = addPhone(w, u.sam, a.PhoneNumber, a.PhoneType || 'mobile', 'ps');
        if (r.error) throw new PSError(r.error, 'InvalidArgument');
        return [phoneObj(r.m, u.sam)];
      } });
    def('Revoke-MgUserSignInSession', { params: { UserId: P('any', 0) }, pipe: 'UserId', syn: 'Revoke-MgUserSignInSession -UserId <user>',
      desc: 'Signs a user out everywhere: every refresh token stops working, on every phone, PC and app. They sign in again (with MFA).',
      ex: ['Revoke-MgUserSignInSession -UserId hnutmeg@mochico.onmicrosoft.com', "Get-MgUser -Filter \"department eq 'Delivery'\" | ForEach-Object { Revoke-MgUserSignInSession -UserId $_.Id }"],
      run: (ctx, a) => { const w = conn(ctx), u = psUser(w, a.UserId); revokeSessions(w, u.sam, 'ps'); return [true]; } });

    // ---------- logs ----------
    def('Get-MgAuditLogSignIn', { params: { Filter: P('string'), Top: P('int'), All: P('switch'), SignInId: P('string') },
      syn: "Get-MgAuditLogSignIn [-Filter \"userPrincipalName eq 'name@mochico.onmicrosoft.com'\"] [-Top <n>] [-All]",
      desc: 'Reads the Entra sign-in logs, newest first: who signed in, to what, from where, with what app, and what Conditional Access did.',
      ex: ["Get-MgAuditLogSignIn -Filter \"userPrincipalName eq 'hnutmeg@mochico.onmicrosoft.com'\"", "Get-MgAuditLogSignIn -Filter \"clientAppUsed eq 'IMAP4'\" | Format-List", "Get-MgAuditLogSignIn -Filter \"status/errorCode eq 50126\" | Group-Object IPAddress"],
      run: (ctx, a) => {
        const w = conn(ctx);
        let all = readSignins(w, 'ps').map(signinObj);
        if (a.SignInId) { all = all.filter(o => o.Id === lc(a.SignInId)); if (!all.length) throw notFound(a.SignInId); }
        return pick(all, a, all[0] || signinObj({ t: 0, name: '', upn: '', app: '', client: '', ip: '', loc: '', status: '', code: 0, inter: true, auth: '', ca: '', pol: [], os: '', browser: '', id: '' }));
      } });
    def('Get-MgAuditLogDirectoryAudit', { params: { Filter: P('string'), Top: P('int'), All: P('switch') },
      syn: "Get-MgAuditLogDirectoryAudit [-Filter \"activityDisplayName eq 'Consent to application'\"] [-Top <n>]",
      desc: 'Reads the Entra audit log, newest first: every change to users, apps and policies, and who made it.',
      ex: ["Get-MgAuditLogDirectoryAudit -Filter \"activityDisplayName eq 'Consent to application'\" | Format-List", "Get-MgAuditLogDirectoryAudit -Filter \"category eq 'Policy'\""],
      run: (ctx, a) => { const w = conn(ctx); return pick(readAudit(w, 'ps').map(auditObj), a, auditObj(audits(w)[0] || { t: 0, act: '', cat: '', svc: '', by: '', target: '', result: '', detail: '', id: '' })); } });

    // ---------- Conditional Access ----------
    const caId = (w, v) => {
      const id = lc(idOf(v));
      if (!id) throw new PSError("Cannot validate argument on parameter 'ConditionalAccessPolicyId'. The argument is null or empty.", 'InvalidData');
      const p = policy(w, id);
      if (!p) { const byName = policyByName(w, idOf(v)); throw notFound(idOf(v), byName ? `That's the name. The ID is ${byName.id}. Or: $p = Get-MgIdentityConditionalAccessPolicy -Filter "displayName eq '${byName.name}'"` : 'List them: Get-MgIdentityConditionalAccessPolicy'); }
      return p;
    };
    // A Graph body (hashtable) -> our policy spec, merged onto an existing policy when updating.
    function specFrom(w, base, a) {
      const spec = base ? JSON.parse(JSON.stringify({ id: base.id, name: base.name, state: base.state, users: base.users, apps: base.apps, clientAppTypes: base.clientAppTypes, grant: base.grant }))
        : { name: '', state: '', users: { include: [], exclude: [], includeRoles: [], excludeRoles: [] }, apps: { include: [] }, clientAppTypes: [], grant: { op: 'OR', controls: [] } };
      const body = a.BodyParameter || {};
      if (a.BodyParameter !== undefined && !isObj(a.BodyParameter)) throw new PSError("Cannot bind parameter 'BodyParameter'. It needs a hashtable like @{ displayName = '...'; state = 'enabled'; ... }", 'InvalidArgument');
      const dn = a.DisplayName !== undefined ? a.DisplayName : key(body, 'displayName');
      const stt = a.State !== undefined ? a.State : key(body, 'state');
      const cond = a.Conditions !== undefined ? a.Conditions : key(body, 'conditions');
      const gc = a.GrantControls !== undefined ? a.GrantControls : key(body, 'grantControls');
      if (dn !== undefined) spec.name = str(dn);
      if (stt !== undefined) { const s = Object.keys(STATES).find(k => lc(k) === lc(stt)); spec.state = s || str(stt); }
      if (cond !== undefined) {
        if (!isObj(cond)) throw new PSError('conditions must be a hashtable: @{ users = @{...}; applications = @{...}; clientAppTypes = @(...) }', 'InvalidArgument');
        const us = key(cond, 'users'), ap = key(cond, 'applications'), ct = key(cond, 'clientAppTypes');
        if (us !== undefined) {
          if (!isObj(us)) throw new PSError('users must be a hashtable: @{ includeUsers = @(\'All\'); excludeUsers = @($bg.Id) }', 'InvalidArgument');
          const iu = key(us, 'includeUsers'), eu = key(us, 'excludeUsers'), ir = key(us, 'includeRoles'), er = key(us, 'excludeRoles');
          spec.users = { include: list(iu).map(str), exclude: list(eu).map(str), includeRoles: list(ir).map(str), excludeRoles: list(er).map(str) };
        }
        if (ap !== undefined) spec.apps = { include: list(key(ap, 'includeApplications')).map(str) };
        if (ct !== undefined) spec.clientAppTypes = list(ct).map(x => { const s = str(x); return ['all', 'browser', 'mobileAppsAndDesktopClients', 'exchangeActiveSync', 'easSupported', 'other'].find(k => lc(k) === lc(s)) || s; });
      }
      if (gc !== undefined) {
        if (!isObj(gc)) throw new PSError("grantControls must be a hashtable: @{ operator = 'OR'; builtInControls = @('block') }", 'InvalidArgument');
        spec.grant = { op: str(key(gc, 'operator') || 'OR').toUpperCase(), controls: list(key(gc, 'builtInControls')).map(x => { const s = str(x); return Object.keys(CONTROLS).find(k => lc(k) === lc(s)) || s; }) };
      }
      return spec;
    }
    function saveOrThrow(w, spec) {
      const r = savePolicy(w, spec, 'ps');
      if (r.error) throw new PSError(r.error, 'InvalidArgument', r.hint || (r.code ? '' : 'Status: 400 (BadRequest)'));
      return r.p;
    }
    def('Get-MgIdentityConditionalAccessPolicy', { params: { ConditionalAccessPolicyId: P('any', 0), Filter: P('string'), All: P('switch'), Top: P('int') },
      syn: "Get-MgIdentityConditionalAccessPolicy [-ConditionalAccessPolicyId <id>] [-Filter \"displayName eq '...'\"]",
      desc: 'Lists the Conditional Access policies: the if-then rules Entra checks at every sign-in.',
      ex: ['Get-MgIdentityConditionalAccessPolicy', "$p = Get-MgIdentityConditionalAccessPolicy -Filter \"displayName eq 'Require MFA for admins'\"", '$p.Conditions.ClientAppTypes'],
      run: (ctx, a) => {
        const w = conn(ctx); readCA(w, 'ps');
        if (a.ConditionalAccessPolicyId !== undefined) return [policyObj(caId(w, a.ConditionalAccessPolicyId))];
        return pick(policies(w).map(policyObj), a, policyObj(policies(w)[0] || { name: '', id: '', state: '', users: { include: [], exclude: [], includeRoles: [], excludeRoles: [] }, apps: { include: [] }, clientAppTypes: [], grant: { op: '', controls: [] } }));
      } });
    def('New-MgIdentityConditionalAccessPolicy', { params: { BodyParameter: P('any', 0), DisplayName: P('string'), State: P('string'), Conditions: P('any'), GrantControls: P('any') },
      syn: "New-MgIdentityConditionalAccessPolicy -BodyParameter @{ displayName = '...'; state = 'enabled'; conditions = @{...}; grantControls = @{...} }",
      desc: 'Makes a Conditional Access policy. state is enabled (On), disabled (Off) or enabledForReportingButNotEnforced (Report-only). Users in excludeUsers must be object IDs.',
      ex: ["$bg = Get-MgUser -UserId breakglass@mochico.onmicrosoft.com",
        "New-MgIdentityConditionalAccessPolicy -BodyParameter @{ displayName = 'Block legacy authentication'; state = 'enabled'; conditions = @{ users = @{ includeUsers = @('All'); excludeUsers = @($bg.Id) }; applications = @{ includeApplications = @('All') }; clientAppTypes = @('exchangeActiveSync','other') }; grantControls = @{ operator = 'OR'; builtInControls = @('block') } }"],
      run: (ctx, a) => {
        const w = conn(ctx);
        const spec = specFrom(w, null, a);
        if (!spec.name) throw new PSError('displayName is required.', 'InvalidArgument', "Add displayName = 'Block legacy authentication' to the body.");
        if (!spec.state) throw new PSError('state is required: enabled, disabled or enabledForReportingButNotEnforced.', 'InvalidArgument');
        if (!spec.apps.include.length) throw new PSError('conditions.applications is required.', 'InvalidArgument', "Add applications = @{ includeApplications = @('All') } inside conditions.");
        return [policyObj(saveOrThrow(w, spec))];
      } });
    def('Update-MgIdentityConditionalAccessPolicy', { params: { ConditionalAccessPolicyId: P('any', 0), BodyParameter: P('any'), DisplayName: P('string'), State: P('string'), Conditions: P('any'), GrantControls: P('any') }, pipe: 'ConditionalAccessPolicyId',
      syn: 'Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId <id> [-State enabled|disabled|enabledForReportingButNotEnforced] [-BodyParameter @{...}]',
      desc: 'Changes a Conditional Access policy. Only the parts you send change.',
      ex: ["$p = Get-MgIdentityConditionalAccessPolicy -Filter \"displayName eq 'Require MFA for admins'\"", 'Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId $p.Id -State enabled'],
      run: (ctx, a) => { const w = conn(ctx), p = caId(w, a.ConditionalAccessPolicyId); saveOrThrow(w, specFrom(w, p, a)); return []; } });
    def('Remove-MgIdentityConditionalAccessPolicy', { params: { ConditionalAccessPolicyId: P('any', 0) }, pipe: 'ConditionalAccessPolicyId',
      syn: 'Remove-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId <id>', desc: 'Deletes a Conditional Access policy. To pause one, set its state to disabled instead.',
      ex: ['Remove-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId $p.Id'],
      run: (ctx, a) => { const w = conn(ctx), p = caId(w, a.ConditionalAccessPolicyId); deletePolicy(w, p.id, 'ps'); return []; } });

    // ---------- enterprise apps and consent ----------
    const spId = (w, v, pname) => {
      const id = lc(idOf(v));
      if (!id) throw new PSError(`Cannot validate argument on parameter '${pname || 'ServicePrincipalId'}'. The argument is null or empty.`, 'InvalidData');
      const a = app(w, id);
      if (!a) { const byName = appByName(w, idOf(v)); throw notFound(idOf(v), byName ? `That's the name. Use the Id: $sp = Get-MgServicePrincipal -Filter "displayName eq '${byName.name}'"` : 'List them: Get-MgServicePrincipal -All'); }
      return a;
    };
    def('Get-MgServicePrincipal', { params: { ServicePrincipalId: P('any', 0), Filter: P('string'), All: P('switch'), Top: P('int') },
      syn: "Get-MgServicePrincipal [-ServicePrincipalId <id>] [-Filter \"displayName eq '...'\"] [-All]",
      desc: 'Lists enterprise applications (service principals): the apps that can sign people in or read data in this tenant.',
      ex: ['Get-MgServicePrincipal -All', "$sp = Get-MgServicePrincipal -Filter \"displayName eq 'Delivery Routes'\"", '$sp | Format-List'],
      run: (ctx, a) => {
        const w = conn(ctx); readApps(w, 'ps');
        if (a.ServicePrincipalId !== undefined) return [spObj(spId(w, a.ServicePrincipalId))];
        return pick(apps(w).map(spObj), a, spObj(apps(w)[0] || { name: 'x', publisher: 'x' }));
      } });
    def('Update-MgServicePrincipal', { params: { ServicePrincipalId: P('any', 0), AccountEnabled: P('switch'), BodyParameter: P('any') }, pipe: 'ServicePrincipalId',
      syn: 'Update-MgServicePrincipal -ServicePrincipalId <id> -AccountEnabled:$false', desc: 'Changes an enterprise app. -AccountEnabled:$false stops anyone signing in to it (and it gets no new tokens).',
      ex: ['Update-MgServicePrincipal -ServicePrincipalId $sp.Id -AccountEnabled:$false'],
      run: (ctx, a) => {
        const w = conn(ctx), x = spId(w, a.ServicePrincipalId);
        let on = a.AccountEnabled;
        if (on === undefined && isObj(a.BodyParameter)) { const v = key(a.BodyParameter, 'accountEnabled'); if (v !== undefined) on = !!v; }
        if (on === undefined) throw new PSError('Nothing to change. Add -AccountEnabled:$false to turn the app off.', 'InvalidArgument');
        setAppEnabled(w, x.id, on, 'ps'); return [];
      } });
    def('Remove-MgServicePrincipal', { params: { ServicePrincipalId: P('any', 0) }, pipe: 'ServicePrincipalId',
      syn: 'Remove-MgServicePrincipal -ServicePrincipalId <id>', desc: 'Deletes an enterprise app from the tenant, with every permission anyone gave it.',
      ex: ['Remove-MgServicePrincipal -ServicePrincipalId $sp.Id'],
      run: (ctx, a) => { const w = conn(ctx), x = spId(w, a.ServicePrincipalId); deleteApp(w, x.id, 'ps'); return []; } });
    def('Get-MgOauth2PermissionGrant', { params: { OAuth2PermissionGrantId: P('string', 0), Filter: P('string'), All: P('switch'), Top: P('int') },
      syn: "Get-MgOauth2PermissionGrant [-Filter \"clientId eq '<app's service principal Id>'\"] [-All]",
      desc: 'Lists delegated permission grants: what each app may do for someone. ConsentType Principal = one user said yes; AllPrincipals = an admin said yes for everyone.',
      ex: ['Get-MgOauth2PermissionGrant -All', "Get-MgOauth2PermissionGrant -Filter \"clientId eq '$($sp.Id)'\" | Format-List"],
      run: (ctx, a) => {
        const w = conn(ctx); readApps(w, 'ps');
        const all = grants(w).map(g => grantObj(w, g));
        if (a.OAuth2PermissionGrantId !== undefined) { const g = all.find(x => x.Id === str(a.OAuth2PermissionGrantId)); if (!g) throw notFound(a.OAuth2PermissionGrantId); return [g]; }
        return pick(all, a, grantObj(w, { app: '', consentType: '', id: '', sam: null, scope: '' }));
      } });
    def('Remove-MgOauth2PermissionGrant', { params: { OAuth2PermissionGrantId: P('any', 0) }, pipe: 'OAuth2PermissionGrantId',
      syn: 'Remove-MgOauth2PermissionGrant -OAuth2PermissionGrantId <id>', desc: 'Takes back the permissions one grant gave an app.',
      ex: ["Get-MgOauth2PermissionGrant -Filter \"clientId eq '$($sp.Id)'\" | Remove-MgOauth2PermissionGrant"],
      run: (ctx, a) => {
        const w = conn(ctx), id = idOf(a.OAuth2PermissionGrantId);
        if (!id) throw new PSError("Cannot validate argument on parameter 'OAuth2PermissionGrantId'. The argument is null or empty.", 'InvalidData');
        if (!grants(w).some(g => g.id === id)) throw notFound(id, 'List them: Get-MgOauth2PermissionGrant -All');
        revokeGrant(w, id, 'ps'); return [];
      } });
    def('Get-MgPolicyAuthorizationPolicy', { params: {}, syn: 'Get-MgPolicyAuthorizationPolicy', desc: 'Shows tenant-wide settings, like whether users may give apps permission (user consent).',
      ex: ['$a = Get-MgPolicyAuthorizationPolicy', '$a.DefaultUserRolePermissions'],
      run: ctx => { const w = conn(ctx); readConsent(w, 'ps'); return [authzObj(w)]; } });
    def('Update-MgPolicyAuthorizationPolicy', { params: { DefaultUserRolePermissions: P('any'), BodyParameter: P('any'), AuthorizationPolicyId: P('string') },
      syn: 'Update-MgPolicyAuthorizationPolicy -DefaultUserRolePermissions @{ PermissionGrantPoliciesAssigned = @(...) }',
      desc: "User consent: @() = users can't give apps permission; @('ManagePermissionGrantsForSelf.microsoft-user-default-low') = only verified publishers, low-risk permissions; ...-legacy = any app (risky).",
      ex: ['Update-MgPolicyAuthorizationPolicy -DefaultUserRolePermissions @{ PermissionGrantPoliciesAssigned = @() }',
        "Update-MgPolicyAuthorizationPolicy -DefaultUserRolePermissions @{ PermissionGrantPoliciesAssigned = @('ManagePermissionGrantsForSelf.microsoft-user-default-low') }"],
      run: (ctx, a) => {
        const w = conn(ctx);
        let pol;
        const dp = a.DefaultUserRolePermissions !== undefined ? a.DefaultUserRolePermissions : isObj(a.BodyParameter) ? key(a.BodyParameter, 'defaultUserRolePermissions') : undefined;
        if (dp !== undefined) { if (!isObj(dp)) throw new PSError('DefaultUserRolePermissions must be a hashtable: @{ PermissionGrantPoliciesAssigned = @() }', 'InvalidArgument'); pol = key(dp, 'permissionGrantPoliciesAssigned'); }
        if (pol === undefined && isObj(a.BodyParameter)) pol = key(a.BodyParameter, 'permissionGrantPolicyIdsAssignedToDefaultUserRole');
        if (pol === undefined) throw new PSError('Nothing to change.', 'InvalidArgument', 'Update-MgPolicyAuthorizationPolicy -DefaultUserRolePermissions @{ PermissionGrantPoliciesAssigned = @() }');
        const ids = list(pol).map(x => lc(str(x)));
        const bad = ids.filter(x => x !== lc(CONSENT_POLICY.low) && x !== lc(CONSENT_POLICY.legacy));
        if (bad.length) throw new PSError(`Permission grant policy '${bad[0]}' was not found.`, 'ObjectNotFound', `Use @(), @('${CONSENT_POLICY.low}') or @('${CONSENT_POLICY.legacy}').`);
        const mode = ids.includes(lc(CONSENT_POLICY.legacy)) ? 'legacy' : ids.includes(lc(CONSENT_POLICY.low)) ? 'low' : 'none';
        setConsent(w, { user: mode }, 'ps');
        return [];
      } });

    L.HELP_INDEX.splice(L.HELP_INDEX.findIndex(x => /^  Files/.test(x)) + 1, 0,
      '  Entra ID (cloud)  Connect-MgGraph  Get-MgUser  Get-MgUserAuthenticationMethod  Revoke-MgUserSignInSession',
      '                    Get-MgUserAuthenticationMicrosoftAuthenticatorMethod  Remove-MgUserAuthenticationMicrosoftAuthenticatorMethod',
      '                    Get-MgUserAuthenticationPhoneMethod  New-/Remove-MgUserAuthenticationPhoneMethod',
      '                    Get-MgAuditLogSignIn  Get-MgAuditLogDirectoryAudit',
      '                    Get-/New-/Update-/Remove-MgIdentityConditionalAccessPolicy',
      '                    Get-/Update-/Remove-MgServicePrincipal  Get-/Remove-MgOauth2PermissionGrant',
      '                    Get-MgPolicyAuthorizationPolicy  Update-MgPolicyAuthorizationPolicy');
  }

  if (window.TOOLS && window.TOOLS.onEnsure) window.TOOLS.onEnsure(ensure);
  window.ENTRA = {
    DOMAIN, TENANT, ME, ROLES, ROLE_NAME, ADMIN_ROLE_IDS, PWD_METHOD, PHONE_IDS, GRAPH_APP, CLIENTS, CLIENT_NAME, CLIENT_OF, LEGACY, STATES, CONTROLS, CONSENT, CONSENT_POLICY, ERRORS, OFFICE_IP, OFFICE_LOC, METHOD_NAME,
    guid, seed, ensure, users, user, isAdmin, roleIds, bgId: BG, dname,
    st, methods, mfaMethods, methodText, readMethods, readUser, deleteMethod, addPhone, normPhone, requireReregister, revokeSessions, revokedSince, resetPassword,
    policies, policy, policyByName, readCA, evaluate, whatIf, savePolicy, setPolicyState, deletePolicy, policySummary, addPolicyRaw,
    addSignin, signins, readSignins, audit, audits, readAudit,
    addApp, addGrant, apps, app, appByName, grants, readApps, setAppEnabled, deleteApp, revokeGrant, appHasAccess, consent, setConsent, readConsent,
    label, note,
  };
})();
