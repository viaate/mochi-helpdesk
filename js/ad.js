// ad.js: a tiny pretend Active Directory for the domain mochi.local.
// The clicky console (aduc.js) and PowerShell (ps.js) both change this same data,
// and the grader (tickets.js) reads it. Everything is plain JSON so it can be saved.
(function () {
  'use strict';
  const DOMAIN = 'mochi.local', ROOT = 'DC=mochi,DC=local', NETBIOS = 'MOCHI';
  const MOCHI = 'OU=Mochi Co,' + ROOT, STAFF = 'OU=Staff,' + MOCHI;
  const OU = {
    root: ROOT, mochi: MOCHI, staff: STAFF,
    bakery: 'OU=Bakery,' + STAFF, front: 'OU=Front Counter,' + STAFF, delivery: 'OU=Delivery,' + STAFF,
    office: 'OU=Office,' + STAFF, it: 'OU=IT,' + STAFF,
    groups: 'OU=Groups,' + MOCHI, ws: 'OU=Workstations,' + MOCHI,
    desktops: 'OU=Desktops,OU=Workstations,' + MOCHI, laptops: 'OU=Laptops,OU=Workstations,' + MOCHI,
    disabled: 'OU=Disabled Accounts,' + MOCHI,
    users: 'CN=Users,' + ROOT, computers: 'CN=Computers,' + ROOT, builtin: 'CN=Builtin,' + ROOT,
    dcs: 'OU=Domain Controllers,' + ROOT,
  };

  class ADError extends Error {
    constructor(msg, kind, hint) { super(msg); this.kind = kind || 'InvalidOperation'; this.hint = hint || ''; }
  }

  const lc = s => String(s == null ? '' : s).toLowerCase();
  const normDN = dn => String(dn || '').split(',').map(p => p.trim().replace(/\s*=\s*/, '=')).join(',').toLowerCase();

  function rng(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647) / 2147483647; }
  function makeGuid(r) {
    const h = n => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join('');
    return `${h(8)}-${h(4)}-4${h(3)}-${'89ab'[Math.floor(r() * 4)]}${h(3)}-${h(12)}`;
  }

  // ---------- seed data ----------
  const CONTAINERS = [
    [ROOT, DOMAIN, 'domain', ''],
    [OU.builtin, 'Builtin', 'builtin', ''],
    [OU.computers, 'Computers', 'container', 'Default container for upgraded computer accounts'],
    [OU.dcs, 'Domain Controllers', 'ou', 'Default container for domain controllers'],
    [OU.users, 'Users', 'container', 'Default container for upgraded user accounts'],
    [MOCHI, 'Mochi Co', 'ou', 'Everything that belongs to Mochi Co.'],
    [STAFF, 'Staff', 'ou', 'People who work here'],
    [OU.bakery, 'Bakery', 'ou', 'Bakers and pastry chefs'],
    [OU.front, 'Front Counter', 'ou', 'Baristas and cashiers'],
    [OU.delivery, 'Delivery', 'ou', 'Delivery drivers'],
    [OU.office, 'Office', 'ou', 'Office and management'],
    [OU.it, 'IT', 'ou', 'The IT team'],
    [OU.groups, 'Groups', 'ou', 'Access groups'],
    [OU.ws, 'Workstations', 'ou', 'Work computers'],
    [OU.desktops, 'Desktops', 'ou', 'Desktop PCs'],
    [OU.laptops, 'Laptops', 'ou', 'Laptops (laptop settings apply here)'],
    [OU.disabled, 'Disabled Accounts', 'ou', 'Accounts of people who left. Kept 30 days.'],
  ];

  // [sam, given, surname, title, dept, container, groups[], extra]
  const PEOPLE = [
    ['kbyteworth', 'Kiwi', 'Byteworth', 'IT Lead', 'IT', OU.it, ['GG-IT', 'VPN-Users', 'Domain Admins'], { office: 'IT Room', phone: '555-0101' }],
    ['mmallow', 'Marsha', 'Mallow', 'CEO', 'Office', OU.office, ['GG-Office', 'FS-Recipes-RW', 'VPN-Users'], { office: 'Corner Desk', phone: '555-0100' }],
    ['dbao', 'Dumpling', 'Bao', 'Office Manager', 'Office', OU.office, ['GG-Office', 'FS-Recipes-Read', 'VPN-Users'], { phone: '555-0102' }],
    ['snibbles', 'Sprout', 'Nibbles', 'Marketing Intern', 'Office', OU.office, ['GG-Office'], { phone: '555-0103' }],
    ['jjellybean', 'Jelly', 'Bean', 'Accountant', 'Office', OU.office, ['GG-Office', 'FS-Recipes-Read'], { phone: '555-0104' }],
    ['bhopkins', 'Bun', 'Hopkins', 'Pastry Chef', 'Bakery', OU.bakery, ['GG-Bakery', 'FS-Recipes-RW', 'Printer-Kitchen'], { phone: '555-0110' }],
    ['bhoneypaw', 'Biscuit', 'Honeypaw', 'Head Baker', 'Bakery', OU.bakery, ['GG-Bakery', 'FS-Recipes-RW', 'Printer-Kitchen'], { phone: '555-0111' }],
    ['cchurro', 'Coco', 'Churro', 'Baker', 'Bakery', OU.bakery, ['GG-Bakery', 'FS-Recipes-RW', 'Printer-Kitchen'], { phone: '555-0112' }],
    ['mmatcha', 'Momo', 'Matcha', 'Cake Decorator', 'Bakery', OU.bakery, ['GG-Bakery', 'FS-Recipes-RW', 'Printer-Kitchen'], { phone: '555-0113' }],
    ['mwhiskers', 'Mocha', 'Whiskers', 'Cashier', 'Front Counter', OU.front, ['GG-FrontCounter', 'App-POS', 'FS-Recipes-Read'], { phone: '555-0120' }],
    ['pribbitson', 'Pip', 'Ribbitson', 'Barista', 'Front Counter', OU.front, ['GG-FrontCounter', 'App-POS', 'FS-Recipes-Read'], { phone: '555-0121' }],
    ['llatte', 'Lulu', 'Latte', 'Shift Lead', 'Front Counter', OU.front, ['GG-FrontCounter', 'App-POS', 'FS-Recipes-Read', 'GG-ShiftLeads'], { phone: '555-0122' }],
    ['ttaro', 'Taro', 'Puff', 'Cashier', 'Front Counter', OU.front, ['GG-FrontCounter', 'App-POS', 'FS-Recipes-Read'], { phone: '555-0123' }],
    ['hnutmeg', 'Hazel', 'Nutmeg', 'Barista', 'Front Counter', OU.front, ['GG-FrontCounter', 'App-POS', 'FS-Recipes-Read'], { phone: '555-0124' }],
    ['wquackley', 'Waffles', 'Quackley', 'Delivery Driver', 'Delivery', OU.delivery, ['GG-Delivery', 'App-DeliveryRoutes', 'VPN-Users'], { phone: '555-0130' }],
    ['zsprinkle', 'Ziggy', 'Sprinkle', 'Delivery Driver', 'Delivery', OU.delivery, ['GG-Delivery', 'App-DeliveryRoutes', 'VPN-Users'], { phone: '555-0131' }],
  ];

  // [name, container, scope, description, sys]
  const GROUPS = [
    ['Domain Admins', OU.users, 'Global', 'Designated administrators of the domain', true],
    ['Domain Users', OU.users, 'Global', 'All domain users', true],
    ['Domain Computers', OU.users, 'Global', 'All workstations and servers joined to the domain', true],
    ['Domain Guests', OU.users, 'Global', 'All domain guests', true],
    ['Enterprise Admins', OU.users, 'Universal', 'Designated administrators of the enterprise', true],
    ['Schema Admins', OU.users, 'Universal', 'Designated administrators of the schema', true],
    ['Administrators', OU.builtin, 'DomainLocal', 'Administrators have complete and unrestricted access to the domain', true],
    ['Users', OU.builtin, 'DomainLocal', 'Users are prevented from making accidental or intentional system-wide changes', true],
    ['Remote Desktop Users', OU.builtin, 'DomainLocal', 'Members in this group are granted the right to logon remotely', true],
    ['GG-Bakery', OU.groups, 'Global', 'Everyone in the bakery'],
    ['GG-FrontCounter', OU.groups, 'Global', 'Everyone at the front counter'],
    ['GG-Delivery', OU.groups, 'Global', 'Everyone in delivery'],
    ['GG-Office', OU.groups, 'Global', 'Everyone in the office'],
    ['GG-IT', OU.groups, 'Global', 'The IT team'],
    ['GG-ShiftLeads', OU.groups, 'Global', 'Shift leads: opens the shift schedule'],
    ['FS-Recipes-Read', OU.groups, 'DomainLocal', 'Recipes share: look only'],
    ['FS-Recipes-RW', OU.groups, 'DomainLocal', 'Recipes share: read and change'],
    ['App-POS', OU.groups, 'Global', 'Can sign in to the cash registers'],
    ['App-DeliveryRoutes', OU.groups, 'Global', 'Can use the delivery route app'],
    ['VPN-Users', OU.groups, 'Global', 'Can connect to work from outside'],
    ['Printer-Kitchen', OU.groups, 'Global', 'Can print to the kitchen printer'],
  ];

  // [name, container, os, description]
  const COMPUTERS = [
    ['DC01', OU.dcs, 'Windows Server 2025 Datacenter', 'Domain controller (the server you are on)'],
    ['BAKERY-PC-01', OU.desktops, 'Windows 11 Pro', 'Kitchen order screen'],
    ['FRONT-PC-01', OU.desktops, 'Windows 11 Pro', 'Register 1'],
    ['FRONT-PC-02', OU.desktops, 'Windows 11 Pro', 'Register 2'],
    ['OFFICE-PC-01', OU.desktops, 'Windows 11 Pro', 'Dumpling\'s desk'],
    ['OFFICE-PC-02', OU.desktops, 'Windows 11 Pro', 'Sprout\'s desk'],
    ['IT-PC-01', OU.desktops, 'Windows 11 Pro', 'IT desk (yours!)'],
    ['LAPTOP-01', OU.laptops, 'Windows 11 Pro', 'Assigned: Marsha Mallow'],
    ['LAPTOP-02', OU.laptops, 'Windows 11 Pro', 'Assigned: Kiwi Byteworth'],
    ['LAPTOP-03', OU.laptops, 'Windows 11 Pro', 'Assigned: Waffles Quackley'],
    ['LAPTOP-04', OU.laptops, 'Windows 11 Pro', 'Assigned: Ziggy Sprinkle'],
    ['LAPTOP-05', OU.laptops, 'Windows 11 Pro', 'Assigned: Jelly Bean'],
    ['LAPTOP-06', OU.laptops, 'Windows 11 Pro', 'Spare'],
    ['LAPTOP-07', OU.laptops, 'Windows 11 Pro', 'Assigned: Biscuit Honeypaw'],
  ];

  const DAY = 86400000;

  function seed() {
    const r = rng(20261206);
    const now = Date.now();
    const w = { v: 1, containers: [], objects: [], log: [], rid: 1100, sidBase: 'S-1-5-21-3141592653-2718281828-1618033988' };
    for (const [dn, name, kind, desc] of CONTAINERS) w.containers.push({ dn, name, kind, desc });
    const sid = rid => `${w.sidBase}-${rid}`;
    const ago = d => now - d * DAY - Math.floor(r() * 7200000);

    for (const [name, parent, scope, desc, sys] of GROUPS) {
      w.objects.push({ id: 'g:' + lc(name), type: 'group', name, sam: name, parent, scope, category: 'Security', desc, members: [], sys: !!sys,
        guid: makeGuid(r), sid: sid(sys ? ({ 'Domain Admins': 512, 'Domain Users': 513, 'Domain Guests': 514, 'Domain Computers': 515, 'Schema Admins': 518, 'Enterprise Admins': 519 }[name] || 544 + w.objects.length) : w.rid++), created: ago(900), modified: ago(30) });
    }
    const builtinUser = (sam, given, desc, enabled, rid, groups) => {
      w.objects.push({ id: lc(sam), type: 'user', sam, name: sam, given: '', surname: '', display: '', upn: '', parent: OU.users,
        enabled, locked: false, badPwd: 0, mustChange: false, pwd: 'Sup3rS3cret!Admin', pwdSet: ago(400), title: '', dept: '', company: '', office: '', phone: '', email: '', desc, manager: '',
        neverExpires: rid === 500, sys: true, guid: makeGuid(r), sid: sid(rid), created: ago(900), modified: ago(60), lastLogon: enabled ? ago(0.1) : 0 });
      for (const g of groups) findGroup(w, g).members.push(lc(sam));
    };
    builtinUser('Administrator', '', 'Built-in account for administering the computer/domain', true, 500, ['Domain Admins', 'Enterprise Admins', 'Schema Admins', 'Administrators']);
    builtinUser('Guest', '', 'Built-in account for guest access to the computer/domain', false, 501, ['Domain Guests']);
    builtinUser('krbtgt', '', 'Key Distribution Center Service Account', false, 502, []);
    findGroup(w, 'Administrators').members.push('g:domain admins', 'g:enterprise admins');
    findGroup(w, 'Users').members.push('g:domain users');

    for (const [sam, given, surname, title, dept, parent, groups, extra] of PEOPLE) {
      const u = {
        id: lc(sam), type: 'user', sam, name: `${given} ${surname}`, given, surname, display: `${given} ${surname}`, upn: `${sam}@${DOMAIN}`,
        parent, enabled: true, locked: false, badPwd: 0, mustChange: false, pwd: 'Mochi!' + sam.slice(0, 3) + '2026', pwdSet: ago(20 + Math.floor(r() * 60)),
        title, dept, company: 'Mochi Co.', office: extra.office || '', phone: extra.phone || '', email: `${sam}@mochi.local`, desc: '', manager: sam === 'mmallow' ? '' : 'mmallow',
        neverExpires: false, guid: makeGuid(r), sid: sid(w.rid++), created: ago(100 + Math.floor(r() * 300)), modified: ago(5), lastLogon: ago(r() * 2),
      };
      w.objects.push(u);
      findGroup(w, 'Domain Users').members.push(u.id);
      for (const g of groups) findGroup(w, g).members.push(u.id);
    }
    for (const [name, parent, os, desc] of COMPUTERS) addComputerRaw(w, name, parent, os, desc, r, ago(200));
    return w;
  }

  function addComputerRaw(w, name, parent, os, desc, r, created) {
    r = r || Math.random;
    const c = { id: 'c:' + lc(name), type: 'computer', name, sam: name + '$', parent, enabled: true, os, osVersion: os.includes('Server') ? '10.0 (26100)' : '10.0 (26100)',
      dns: `${lc(name)}.${DOMAIN}`, desc: desc || '', guid: makeGuid(r), sid: `${w.sidBase}-${w.rid++}`, created: created || Date.now(), modified: Date.now(), pwdSet: Date.now() - 9 * DAY, lastLogon: Date.now() - 3600000, ip: '10.0.0.' + (20 + (w.rid % 200)) };
    w.objects.push(c);
    const dc = findGroup(w, name === 'DC01' ? null : 'Domain Computers');
    if (dc) dc.members.push(c.id);
    return c;
  }

  // ---------- lookups ----------
  function byId(w, id) { return w.objects.find(o => o.id === id) || null; }
  function findGroup(w, name) { if (!name) return null; const k = 'g:' + lc(name); return w.objects.find(o => o.id === k) || null; }
  function user(w, sam) { const o = byId(w, lc(sam)); return o && o.type === 'user' ? o : null; }
  function comp(w, name) { return byId(w, 'c:' + lc(String(name).replace(/\$$/, ''))); }
  function dnOf(o) { return o.dn || `CN=${o.name},${o.parent}`; }
  function container(w, dn) { const k = normDN(dn); return w.containers.find(c => normDN(c.dn) === k) || null; }
  function parentDN(dn) { const i = dn.indexOf(','); return i < 0 ? '' : dn.slice(i + 1); }
  function isUnder(dn, base) { const a = normDN(dn), b = normDN(base); return a === b || a.endsWith(',' + b); }
  function canonical(dn) { // OU=Bakery,OU=Staff,OU=Mochi Co,DC=mochi,DC=local -> mochi.local/Mochi Co/Staff/Bakery
    const parts = dn.split(',').map(p => p.trim());
    const dc = parts.filter(p => /^dc=/i.test(p)).map(p => p.slice(3)).join('.');
    const rest = parts.filter(p => !/^dc=/i.test(p)).map(p => p.replace(/^(ou|cn)=/i, '')).reverse();
    return [dc, ...rest].join('/');
  }
  function children(w, dn) {
    const k = normDN(dn);
    return {
      containers: w.containers.filter(c => normDN(parentDN(c.dn)) === k && c.kind !== 'domain'),
      objects: w.objects.filter(o => normDN(o.parent) === k),
    };
  }
  function groupsOf(w, id) { return w.objects.filter(o => o.type === 'group' && o.members.includes(id)); }
  function primaryGroupId(o) { return o.type === 'user' ? 'g:domain users' : o.type === 'computer' ? (o.name === 'DC01' ? '' : 'g:domain computers') : ''; }
  function membersOf(w, g, recursive, seen) {
    seen = seen || new Set();
    const out = [];
    for (const id of g.members) {
      const m = byId(w, id); if (!m || seen.has(id)) continue; seen.add(id);
      if (recursive && m.type === 'group') out.push(...membersOf(w, m, true, seen)); else out.push(m);
    }
    return out;
  }

  // Resolve an identity the way the AD cmdlets do: DN, GUID, SID or logon name.
  function resolve(w, ident, types, opts) {
    opts = opts || {};
    if (ident && typeof ident === 'object') {
      if (ident.__id) { const o = byId(w, ident.__id); if (o && (!types || types.includes(o.type))) return o; }
      if (ident.__cdn) { const c = container(w, ident.__cdn); if (c && types && types.includes('ou')) return c; }
      ident = ident.__id || ident.DistinguishedName || ident.Name || '';
    }
    const s = String(ident == null ? '' : ident).trim();
    if (!s) return null;
    const pool = w.objects.filter(o => !types || types.includes(o.type));
    if (s.includes('=') && s.includes(',')) {
      const k = normDN(s);
      const o = pool.find(o => normDN(dnOf(o)) === k);
      if (o) return o;
      if (types && types.includes('ou')) return container(w, s);
      return null;
    }
    const ls = lc(s);
    let o = pool.find(o => lc(o.guid) === ls || lc(o.sid) === ls);
    if (o) return o;
    if (opts.dnOnly) return null; // Move-ADObject wants a DN or GUID
    o = pool.find(o => lc(o.sam) === ls);
    if (o) return o;
    o = pool.find(o => o.type === 'computer' && lc(o.sam) === ls + '$');
    if (o) return o;
    if (types && types.includes('ou')) { const c = w.containers.find(c => lc(c.name) === ls && c.kind === 'ou'); if (c) return c; }
    return null;
  }

  // ---------- rules ----------
  const POLICY = { min: 8 };
  // The minimum length comes from the domain's Group Policy (sec.js) when there is one, so raising it in GPMC really matters.
  const minLen = w => (window.SEC && w && w.gpo) ? window.SEC.minPwLen(w) : POLICY.min;
  function passwordProblem(pwd, sam, w) {
    pwd = String(pwd || '');
    const min = minLen(w);
    if (window.SEC && w && w.gpo && window.SEC.domainPolicy(w).PasswordComplexity === false) return pwd.length < min ? `Too short: it needs at least ${min} characters.` : '';
    const kinds = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(re => re.test(pwd)).length;
    if (pwd.length < min) return `Too short: it needs at least ${min} characters.`;
    if (kinds < 3) return 'Needs 3 of these 4: UPPERCASE, lowercase, numbers, symbols.';
    if (sam && sam.length >= 3 && lc(pwd).includes(lc(sam))) return 'It can\'t contain the logon name.';
    return '';
  }
  const PWD_MSG = 'The password does not meet the length, complexity, or history requirement of the domain.';

  // ---------- change log ----------
  function stamp(w, o, op, by, detail) {
    const t = Date.now();
    o.modified = t;
    w.log.push({ t, op, id: o.id || ('ou:' + lc(o.dn)), by: by || 'gui', d: detail || '' });
    if (w.log.length > 600) w.log.splice(0, w.log.length - 600);
  }
  function read(w, o, by) { if (!o || !o.id) return; w.log.push({ t: Date.now(), op: 'read', id: o.id, by: by || 'gui' }); if (w.log.length > 600) w.log.splice(0, w.log.length - 600); }

  // ---------- changes ----------
  function need(o, what) { if (!o) throw new ADError(`Cannot find ${what || 'that object'}.`, 'ObjectNotFound'); return o; }
  function unlock(w, o, by) { need(o); if (o.type !== 'user') return; if (o.locked || o.badPwd) { o.locked = false; o.badPwd = 0; stamp(w, o, 'unlock', by); } }
  function setEnabled(w, o, on, by) {
    need(o);
    if (on && o.type === 'user' && !o.pwd) throw new ADError(PWD_MSG, 'PasswordPolicy', 'Give the account a password first.');
    if (o.enabled !== !!on) { o.enabled = !!on; stamp(w, o, on ? 'enable' : 'disable', by); }
  }
  function setPassword(w, o, pwd, opts, by) {
    need(o); opts = opts || {};
    if (o.type === 'computer') { o.pwdSet = Date.now(); stamp(w, o, 'resetpwd', by); return; }
    const p = passwordProblem(pwd, o.sam, w);
    if (p) throw new ADError(PWD_MSG, 'PasswordPolicy', p);
    o.pwd = String(pwd); o.pwdSet = Date.now(); o.badPwd = 0;
    if (opts.mustChange !== undefined) o.mustChange = !!opts.mustChange; else o.mustChange = false;
    if (opts.unlock) o.locked = false;
    stamp(w, o, 'resetpwd', by);
  }
  const ATTRS = ['title', 'dept', 'company', 'office', 'phone', 'email', 'desc', 'given', 'surname', 'display', 'upn', 'manager', 'mustChange', 'os',
    'initials', 'web', 'street', 'pobox', 'city', 'state', 'zip', 'country', 'profilePath', 'scriptPath', 'homeDrive', 'homeDir',
    'homePhone', 'pager', 'mobile', 'fax', 'ipPhone', 'notes', 'location', 'expires',
    'neverExpires', 'cantChange', 'reversible', 'smartcard', 'sensitive', 'desOnly', 'aes128', 'aes256', 'noPreauth'];
  const BOOLS = ['mustChange', 'neverExpires', 'cantChange', 'reversible', 'smartcard', 'sensitive', 'desOnly', 'aes128', 'aes256', 'noPreauth'];
  function setAttrs(w, o, attrs, by) {
    need(o);
    let changed = [];
    for (const k of Object.keys(attrs)) {
      if (!ATTRS.includes(k)) continue;
      let v = attrs[k];
      if (BOOLS.includes(k)) v = !!v; else v = v == null ? '' : String(v);
      if (k === 'manager' && v) { const m = resolve(w, v, ['user']); if (!m) throw new ADError(`Cannot find an object with identity: '${v}' under: '${ROOT}'.`, 'ObjectNotFound'); v = m.id; }
      if ((o[k] === undefined ? (BOOLS.includes(k) ? false : '') : o[k]) !== v) { o[k] = v; changed.push(k); }
    }
    if (changed.length) stamp(w, o, 'set', by, changed.join(','));
  }
  function createUser(w, spec, by) {
    const parent = spec.parent || OU.users;
    const c = container(w, parent);
    if (!c) throw new ADError('Directory object not found', 'ObjectNotFound', `Check the -Path. It should look like 'OU=Bakery,OU=Staff,OU=Mochi Co,${ROOT}'.`);
    if (c.kind === 'builtin' || c.kind === 'domain' && false) throw new ADError('Access is denied', 'PermissionDenied');
    const name = String(spec.name || '').trim();
    if (!name) throw new ADError('Cannot validate argument on parameter \'Name\'. The argument is null or empty.', 'InvalidData');
    const sam = String(spec.sam || name).trim();
    if (sam.length > 20) throw new ADError('The name provided is not a properly formed account name.', 'InvalidData', 'Logon names (sAMAccountName) can be at most 20 characters.');
    if (/["\/\\\[\]:;|=,+*?<>@]/.test(sam)) throw new ADError('The name provided is not a properly formed account name.', 'InvalidData');
    if (w.objects.some(o => lc(o.sam) === lc(sam))) throw new ADError('The specified account already exists', 'ResourceExists');
    if (w.objects.some(o => normDN(o.parent) === normDN(c.dn) && lc(o.name) === lc(name))) throw new ADError('An attempt was made to add an object to the directory with a name that is already in use', 'ResourceExists');
    if (spec.pwd != null && spec.pwd !== '') { const p = passwordProblem(spec.pwd, sam, w); if (p) throw new ADError(PWD_MSG, 'PasswordPolicy', p); }
    if (spec.enabled && !spec.pwd) throw new ADError(PWD_MSG, 'PasswordPolicy', 'An account can\'t be enabled without a password. Add -AccountPassword.');
    let id = lc(sam); if (byId(w, id)) { let n = 2; while (byId(w, id + '~' + n)) n++; id += '~' + n; } // a renamed user may still hold this id
    const u = { id, type: 'user', sam, name, given: spec.given || '', surname: spec.surname || '', display: spec.display || '', upn: spec.upn || '',
      parent: c.dn, enabled: !!spec.enabled, locked: false, badPwd: 0, mustChange: !!spec.mustChange, pwd: spec.pwd || '', pwdSet: spec.pwd ? Date.now() : 0,
      title: spec.title || '', dept: spec.dept || '', company: spec.company || '', office: spec.office || '', phone: spec.phone || '', email: spec.email || '', desc: spec.desc || '', manager: '',
      neverExpires: false, guid: makeGuid(Math.random), sid: `${w.sidBase}-${w.rid++}`, created: Date.now(), modified: Date.now(), lastLogon: 0 };
    if (spec.manager) { const m = resolve(w, spec.manager, ['user']); if (m) u.manager = m.id; }
    w.objects.push(u);
    findGroup(w, 'Domain Users').members.push(u.id);
    stamp(w, u, 'create', by);
    return u;
  }
  function createGroup(w, spec, by) {
    const c = container(w, spec.parent);
    if (!c) throw new ADError('Directory object not found', 'ObjectNotFound');
    const name = String(spec.name || '').trim(), sam = String(spec.sam || name).trim();
    if (!name) throw new ADError("Cannot validate argument on parameter 'Name'. The argument is null or empty.", 'InvalidData');
    if (w.objects.some(o => lc(o.sam) === lc(sam) || o.id === 'g:' + lc(name))) throw new ADError('The specified group already exists.', 'ResourceExists');
    const g = { id: 'g:' + lc(name), type: 'group', name, sam, parent: c.dn, scope: spec.scope || 'Global', category: spec.category || 'Security', desc: spec.desc || '', members: [], sys: false,
      guid: makeGuid(Math.random), sid: `${w.sidBase}-${w.rid++}`, created: Date.now(), modified: Date.now() };
    w.objects.push(g);
    stamp(w, g, 'create', by);
    return g;
  }
  function createOU(w, spec, by) {
    const p = container(w, spec.parent);
    if (!p) throw new ADError('Directory object not found', 'ObjectNotFound');
    if (p.kind !== 'ou' && p.kind !== 'domain') throw new ADError('The requested operation did not satisfy one or more constraints associated with the class of the object.', 'InvalidOperation');
    const name = String(spec.name || '').trim();
    if (!name) throw new ADError("Cannot validate argument on parameter 'Name'. The argument is null or empty.", 'InvalidData');
    if (/[,+"\\<>;=#]/.test(name)) throw new ADError('An invalid dn syntax has been specified.', 'InvalidData');
    const dn = `OU=${name},${p.dn}`;
    if (container(w, dn) || w.objects.some(o => normDN(o.parent) === normDN(p.dn) && lc(o.name) === lc(name))) throw new ADError('An attempt was made to add an object to the directory with a name that is already in use', 'ResourceExists');
    const c = { dn, name, kind: 'ou', desc: spec.desc || '', protect: spec.protect !== false };
    w.containers.push(c);
    stamp(w, c, 'create', by);
    return c;
  }
  function removeContainer(w, dn, by) {
    const c = container(w, dn);
    if (!c) throw new ADError('Directory object not found', 'ObjectNotFound');
    if (c.kind !== 'ou' || CONTAINERS.some(x => normDN(x[0]) === normDN(c.dn))) throw new ADError('Access is denied', 'PermissionDenied');
    if (c.protect !== false) throw new ADError('Access is denied', 'PermissionDenied', 'It is protected from accidental deletion.');
    for (const o of w.objects.filter(o => isUnder(o.parent, c.dn))) remove(w, o, by);
    w.containers = w.containers.filter(x => !isUnder(x.dn, c.dn));
    w.log.push({ t: Date.now(), op: 'delete', id: 'ou:' + lc(c.dn), by: by || 'gui' });
  }
  function remove(w, o, by) {
    need(o);
    if (o.sys || (o.type === 'computer' && o.name === 'DC01')) throw new ADError('Access is denied', 'PermissionDenied', 'That one is a built-in object. The domain needs it!');
    if (o.type === 'group' && o.members.length && false) {}
    w.objects = w.objects.filter(x => x !== o);
    for (const g of w.objects) if (g.type === 'group') g.members = g.members.filter(m => m !== o.id);
    w.log.push({ t: Date.now(), op: 'delete', id: o.id, by: by || 'gui' });
  }
  function addMember(w, g, m, by) {
    need(g); need(m);
    if (g.type !== 'group') throw new ADError('That isn\'t a group.', 'InvalidType');
    if (g.id === m.id) throw new ADError('A group can\'t be a member of itself.', 'InvalidOperation');
    if (g.members.includes(m.id)) return false;
    g.members.push(m.id); stamp(w, g, 'addmember', by, m.id); stamp(w, m, 'joined', by, g.id);
    return true;
  }
  function removeMember(w, g, m, by) {
    need(g); need(m);
    if (!g.members.includes(m.id)) throw new ADError(`The specified account name is not a member of the group`, 'ObjectNotFound');
    if (primaryGroupId(m) === g.id) throw new ADError('The user cannot be removed from a group because the group is currently the user\'s primary group', 'InvalidOperation', 'Domain Users is everyone\'s primary group, so AD won\'t let you remove it. That\'s okay!');
    g.members = g.members.filter(x => x !== m.id); stamp(w, g, 'removemember', by, m.id); stamp(w, m, 'left', by, g.id);
  }
  function move(w, o, targetDn, by) {
    need(o);
    const c = container(w, targetDn);
    if (!c) throw new ADError('Directory object not found', 'ObjectNotFound', `Check the -TargetPath. It should look like 'OU=Laptops,OU=Workstations,OU=Mochi Co,${ROOT}'.`);
    if (o.sys) throw new ADError('Access is denied', 'PermissionDenied', 'Built-in objects stay where they are.');
    if (c.kind === 'builtin' || c.kind === 'domain') throw new ADError('The requested operation did not satisfy one or more constraints associated with the class of the object.', 'InvalidOperation');
    if (normDN(o.parent) === normDN(c.dn)) return;
    if (w.objects.some(x => x !== o && normDN(x.parent) === normDN(c.dn) && lc(x.name) === lc(o.name))) throw new ADError('An attempt was made to add an object to the directory with a name that is already in use', 'ResourceExists');
    o.parent = c.dn; stamp(w, o, 'move', by, c.dn);
  }
  // Rename a user (a name change after marriage, a typo...). The internal id stays put, like the objectGUID does,
  // so group memberships, managers and tickets keep pointing at the same person.
  function renameUser(w, o, spec, by) {
    need(o);
    if (o.type !== 'user') throw new ADError('The requested operation did not satisfy one or more constraints associated with the class of the object.', 'InvalidOperation');
    if (o.sys) throw new ADError('Access is denied', 'PermissionDenied', 'Built-in accounts keep their names here.');
    const name = String(spec.name == null ? o.name : spec.name).trim();
    const sam = String(spec.sam == null ? o.sam : spec.sam).trim();
    const upn = spec.upn == null ? (o.upn || '') : String(spec.upn).trim();
    if (!name) throw new ADError("Cannot validate argument on parameter 'NewName'. The argument is null or empty.", 'InvalidData');
    if (name.length > 64) throw new ADError('A value for the attribute was not in the acceptable range of values.', 'InvalidData', 'A full name (cn) can be at most 64 characters.');
    if (!sam || sam.length > 20 || /["\/\\\[\]:;|=,+*?<>@]/.test(sam)) throw new ADError('The name provided is not a properly formed account name.', 'InvalidData', 'Logon names (sAMAccountName) can be at most 20 characters and can\'t use " / \\ [ ] : ; | = , + * ? < > @');
    if (w.objects.some(x => x !== o && lc(x.sam) === lc(sam))) throw new ADError('The specified account already exists', 'ResourceExists');
    if (upn && w.objects.some(x => x !== o && x.upn && lc(x.upn) === lc(upn))) throw new ADError('The specified account already exists', 'ResourceExists', 'Another user already has that logon name (UPN).');
    if (w.objects.some(x => x !== o && normDN(x.parent) === normDN(o.parent) && lc(x.name) === lc(name))) throw new ADError('An attempt was made to add an object to the directory with a name that is already in use', 'ResourceExists');
    const next = { name, sam, upn, given: spec.given == null ? (o.given || '') : String(spec.given).trim(), surname: spec.surname == null ? (o.surname || '') : String(spec.surname).trim(),
      display: spec.display == null ? (o.display || '') : String(spec.display).trim() };
    const changed = Object.keys(next).filter(k => (o[k] || '') !== next[k]);
    if (!changed.length) return;
    Object.assign(o, next);
    if (o.dn) o.dn = `CN=${name},${o.parent}`;
    stamp(w, o, 'rename', by, changed.join(','));
  }

  function clone(w) { return JSON.parse(JSON.stringify(w)); }
  function modifiedIds(w, since) { return [...new Set(w.log.filter(e => e.t >= since && e.op !== 'read').map(e => e.id))]; }

  window.AD = {
    DOMAIN, ROOT, NETBIOS, OU, ADError, POLICY, PWD_MSG,
    lc, normDN, seed, clone, byId, findGroup, user, comp, dnOf, container, parentDN, isUnder, canonical, children, groupsOf, membersOf, primaryGroupId,
    resolve, passwordProblem, minLen, read, unlock, setEnabled, setPassword, setAttrs, createUser, createGroup, createOU, removeContainer, remove, addMember, removeMember, move, renameUser, addComputerRaw, modifiedIds,
  };
})();
