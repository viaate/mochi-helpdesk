// intel.js: the threat intelligence model behind the Threat Intelligence app (apps/intel.js), unlocked by CompTIA CySA+.
// A small reputation database (IPs, domains, file hashes), threat bulletins, and Defender-style custom indicators.
// It only looks things up and blocks them: nothing here reaches out to, scans or attacks anyone.
//
// w.intel = { indicators: [{ id, type:'ip'|'domain'|'hash', value, action, title, desc, created, by }], lookups: [{ value, t }], bulletins: [...], next }
// Change log: a lookup reads 'intel:lookup:<value>', opening the indicators list reads 'intel:indicators',
// reading a bulletin reads 'intel:bulletin:<id>', adding or removing an indicator writes 'ind:<value>' (create / set / delete).
(function () {
  'use strict';
  const DAY = 86400000;
  const lc = s => String(s == null ? '' : s).trim().toLowerCase();
  const stamp = (w, id, op, by, d) => window.SEC.stamp(w, id, op, by, d);

  // Real-looking but never real: attackers only use the documentation ranges (192.0.2.x, 198.51.100.x, 203.0.113.x),
  // documentation AS numbers (64496-64511), and .example domains.
  const HASH = {
    invoice: 'a3f5c09e7b1d4e2f86c0b9a47d13e5f2c8b6a0d94e7f3c1b25d8e6f0a9c4b7e1',
    miner: '5d1e8c3a9f0b7e624c18d0a3b9e7f5c2a6d4b8e0f1c3a5e79b2d4f6a8c0e1b3d',
    crumble: '0c7e9a2f4b6d8e1a3c5f7b9d0e2a4c6f8b1d3e5a7c9f0b2d4e6a8c1f3b5d7e9a',
  };
  // first / last: days ago. related: other values in this database. seen: filled in from the world (see seenIn).
  const DB = [
    { value: '203.0.113.66', type: 'ip', rep: 'Malicious', score: 96, cat: 'Command and control, password spraying', owner: 'Cloudy VPS Ltd. (AS64500)', country: 'Unknown (rented server)', first: 214, last: 1,
      related: ['crumble-update.example', HASH.invoice], tags: ['Crumble gang', 'C2', 'Password spray'],
      note: 'Rented server used by the Crumble ransomware gang. It sprays passwords at small businesses, and infected PCs check in with it for orders. Mochi Co. saw it before: it sprayed passwords at DC01 earlier this year.' },
    { value: 'crumble-update.example', type: 'domain', rep: 'Malicious', score: 98, cat: 'Malware download site (fake software update)', owner: 'Registrar: NoQuestions Domains (privacy on)', country: 'Hosted on 203.0.113.66', first: 6, last: 0,
      related: ['203.0.113.66', HASH.invoice], tags: ['Crumble gang', 'Malware delivery', 'Newly registered'],
      note: 'Registered 6 days ago. Phishing emails about an "unpaid invoice" link here, and the site hands out invoice_viewer.exe. A brand new domain that copies a real-sounding name is a classic warning sign.' },
    { value: HASH.invoice, type: 'hash', rep: 'Malicious', score: 99, cat: 'Remote access trojan (Trojan:Win32/Crumbler.A)', owner: 'File names seen: invoice_viewer.exe, Invoice_Dec.pdf.exe', country: '', first: 5, last: 0, size: '1.4 MB',
      detections: '58 of 72 security vendors flag this file', names: ['invoice_viewer.exe', 'Invoice_Dec.pdf.exe'],
      related: ['crumble-update.example', '203.0.113.66'], tags: ['Crumble gang', 'RAT', 'Loader'],
      note: 'Pretends to open an invoice. It really installs a remote access trojan that phones home to 203.0.113.66 and later drops the Crumble ransomware. Block it by its SHA-256 hash: renaming the file doesn\'t change the hash.' },
    { value: '13.107.42.14', type: 'ip', rep: 'Clean', score: 0, cat: 'Microsoft 365 (OneDrive, Teams)', owner: 'Microsoft Corporation (AS8068)', country: 'United States', first: 3200, last: 0,
      related: [], tags: ['Microsoft', 'Cloud service', 'Shared address'],
      note: 'A Microsoft 365 service address. Every Windows PC with OneDrive or Teams talks to it all day. Infected PCs talk to it too, because they\'re still normal PCs, so careless bulletins sometimes list it. Blocking it would break OneDrive and Teams for everyone.' },
    { value: '198.51.100.201', type: 'ip', rep: 'Clean', score: 0, cat: 'Business partner: mail server', owner: 'Sugar Supply Co. (AS64510)', country: 'United States', first: 1400, last: 0,
      related: ['sugarsupply.example'], tags: ['Known partner', 'Email'],
      note: 'The real mail server of Sugar Supply Co., Mochi Co.\'s sugar supplier. Its mail passes SPF, DKIM and DMARC. The phishing campaign only copied Sugar Supply\'s name, so some victims reported real Sugar Supply emails too, and the bulletin picked up this address by mistake.' },
    { value: 'sugarsupply.example', type: 'domain', rep: 'Clean', score: 0, cat: 'Business partner', owner: 'Sugar Supply Co.', country: '', first: 4100, last: 0,
      related: ['198.51.100.201'], tags: ['Known partner'], note: 'Sugar Supply Co.\'s real domain. Mochi Co. orders sugar from them every week.' },
    { value: 'sugarsupp1y.example', type: 'domain', rep: 'Malicious', score: 94, cat: 'Phishing (lookalike domain)', owner: 'Registrar: NoQuestions Domains (privacy on)', country: '', first: 9, last: 0,
      related: ['sugarsupply.example'], tags: ['Lookalike', 'Phishing'], note: 'A lookalike of sugarsupply.example with a 1 instead of the l. Used to send fake invoices.' },
    { value: 'mochi-pos.example', type: 'domain', rep: 'Clean', score: 0, cat: 'Business partner: point of sale', owner: 'Mochi POS Inc.', country: '', first: 2900, last: 0,
      related: ['198.51.100.40'], tags: ['Known partner'], note: 'The company behind the cafe\'s tills. Not ours to scan or block.' },
    { value: '198.51.100.40', type: 'ip', rep: 'Clean', score: 0, cat: 'Business partner: point of sale cloud', owner: 'Mochi POS Inc. (AS64511)', country: 'United States', first: 2900, last: 0,
      related: ['mochi-pos.example'], tags: ['Known partner'], note: 'Mochi POS\'s cloud service. The tills sync sales to it every few minutes.' },
    { value: '198.51.100.99', type: 'ip', rep: 'Malicious', score: 91, cat: 'Brute force: Remote Desktop and VPN password guessing', owner: 'QuickVPS Hosting (AS64502)', country: 'Unknown (rented server)', first: 21, last: 0,
      related: [], tags: ['Brute force', 'RDP', 'Low and slow'],
      note: 'Reported by 37 organizations this month. It guesses passwords slowly, a few tries at a time, so accounts don\'t lock out. When it gets in, it usually makes a new admin account so it can come back later.' },
    { value: '192.0.2.150', type: 'ip', rep: 'Malicious', score: 97, cat: 'Command and control (Crumble ransomware)', owner: 'Unknown hosting (AS64503)', country: 'Unknown', first: 120, last: 2,
      related: ['192.0.2.151', HASH.crumble], tags: ['Crumble gang', 'C2'], note: 'Crumble ransomware\'s main control server. DC01\'s firewall already blocks it.' },
    { value: '192.0.2.151', type: 'ip', rep: 'Malicious', score: 95, cat: 'Command and control (backup)', owner: 'Unknown hosting (AS64503)', country: 'Unknown', first: 60, last: 2,
      related: ['192.0.2.150'], tags: ['Crumble gang', 'C2'], note: 'Crumble\'s backup control server. DC01\'s firewall already blocks it.' },
    { value: HASH.crumble, type: 'hash', rep: 'Malicious', score: 99, cat: 'Ransomware (Ransom:Win32/Crumble)', owner: 'File names seen: crumble.exe, svc_update.exe', country: '', first: 130, last: 3, size: '820 KB',
      detections: '66 of 72 security vendors flag this file', names: ['crumble.exe', 'svc_update.exe'], related: ['192.0.2.150'], tags: ['Crumble gang', 'Ransomware'],
      note: 'The Crumble ransomware itself. It scrambles files and renames them to .crumbled.' },
    { value: '192.0.2.88', type: 'ip', rep: 'Malicious', score: 88, cat: 'Crypto-mining pool', owner: 'Unknown hosting (AS64504)', country: 'Unknown', first: 300, last: 4,
      related: [HASH.miner], tags: ['Coin miner'], note: 'A mining pool that crypto-miners send their work to. Seen in the svch0st.exe miner on the kitchen PC.' },
    { value: HASH.miner, type: 'hash', rep: 'Malicious', score: 90, cat: 'Coin miner (Trojan:Win32/CoinMiner)', owner: 'File names seen: svch0st.exe', country: '', first: 280, last: 4, size: '2.1 MB',
      detections: '51 of 72 security vendors flag this file', names: ['svch0st.exe'], related: ['192.0.2.88'], tags: ['Coin miner'], note: 'A crypto-miner that hides behind a name like svchost.exe, with a zero instead of an o.' },
    { value: '198.51.100.77', type: 'ip', rep: 'Malicious', score: 86, cat: 'Phishing mail server', owner: 'Unknown hosting (AS64505)', country: 'Unknown', first: 45, last: 3,
      related: [], tags: ['Phishing'], note: 'Sends phishing emails that pretend to be password resets and invoices.' },
    { value: '203.0.113.9', type: 'ip', rep: 'Suspicious', score: 64, cat: 'Sign-ins with stolen passwords', owner: 'Budget VPN Co. (AS64506)', country: 'Unknown (VPN)', first: 30, last: 5,
      related: [], tags: ['VPN exit', 'Account takeover'], note: 'A VPN exit address. Lots of people use it, some of them attackers. It was used to sign in with Jelly\'s stolen password.' },
    { value: '203.0.113.200', type: 'ip', rep: 'Malicious', score: 93, cat: 'Command and control (SugarRAT)', owner: 'Unknown hosting (AS64507)', country: 'Unknown', first: 25, last: 6,
      related: [], tags: ['RAT', 'C2'], note: 'Control server for SugarRAT. DC01\'s firewall already blocks it.' },
    { value: '8.8.8.8', type: 'ip', rep: 'Clean', score: 0, cat: 'Public DNS resolver', owner: 'Google LLC (AS15169)', country: 'United States', first: 5000, last: 0,
      related: [], tags: ['DNS', 'Shared address'], note: 'Google Public DNS. Millions of devices use it.' },
    { value: '1.1.1.1', type: 'ip', rep: 'Clean', score: 0, cat: 'Public DNS resolver', owner: 'Cloudflare, Inc. (AS13335)', country: 'United States', first: 2900, last: 0,
      related: [], tags: ['DNS', 'Shared address'], note: 'Cloudflare\'s public DNS resolver.' },
    { value: 'microsoft.com', type: 'domain', rep: 'Clean', score: 0, cat: 'Software vendor', owner: 'Microsoft Corporation', country: '', first: 9000, last: 0, related: [], tags: ['Microsoft'], note: 'Microsoft\'s own website.' },
  ];
  const TYPE_NAME = { ip: 'IP address', domain: 'Domain', hash: 'File hash (SHA-256)' };
  const ACTIONS = { ip: ['Block execution', 'Warn', 'Audit', 'Allow'], domain: ['Block execution', 'Warn', 'Audit', 'Allow'], hash: ['Block and remediate', 'Block execution', 'Warn', 'Audit', 'Allow'] };
  const blocks = a => /^Block/.test(a || '');

  // ---------------- bulletins ----------------
  const BULLETINS = {
    weekly: { id: 'weekly', from: 'Bakery-ISAC', title: 'Weekly brief: gift card scams before the holidays', sev: 'Info', ago: 4 * DAY,
      body: ['Scammers are emailing small businesses pretending to be the owner and asking staff to buy gift cards "for a client". Remind your team: urgency plus secrecy plus gift cards is always a scam.', 'No indicators to block this week. Talk to your people instead.'], iocs: [] },
    patch: { id: 'patch', from: 'Mochi IT (Kiwi)', title: 'Patch Tuesday: install this month\'s Windows updates', sev: 'Info', ago: 6 * DAY,
      body: ['Microsoft released this month\'s security updates. Two are being exploited already, so updates go out to every PC this week.', 'Reminder: a patch you didn\'t install protects nobody. Hoo.'], iocs: [] },
    flash: { id: 'flash', from: 'Bakery-ISAC', title: 'FLASH: Crumble gang sends fake invoice viewer to bakeries', sev: 'High', ago: 40 * 60000,
      body: ['The Crumble ransomware gang is emailing bakeries a fake "unpaid invoice" that pretends to come from Sugar Supply Co. The link downloads invoice_viewer.exe, a remote access trojan. A few days later the gang runs Crumble ransomware.',
        'Members report the indicators below. As always: look each one up before you block it. Shared bulletins get things wrong sometimes.',
        'Indicators are defanged ([.] instead of .) so nobody clicks them by accident.'],
      iocs: [
        { show: '203.0.113[.]66', value: '203.0.113.66', type: 'ip', role: 'Command and control server' },
        { show: 'crumble-update[.]example', value: 'crumble-update.example', type: 'domain', role: 'Download site for the fake invoice viewer' },
        { show: HASH.invoice, value: HASH.invoice, type: 'hash', role: 'SHA-256 of invoice_viewer.exe' },
        { show: '13.107.42[.]14', value: '13.107.42.14', type: 'ip', role: 'Contacted by infected PCs' },
        { show: '198.51.100[.]201', value: '198.51.100.201', type: 'ip', role: 'Sent the invoice emails' },
      ] },
  };

  // ---------------- model ----------------
  function seed(w) {
    const now = Date.now();
    w.intel = { indicators: [], lookups: [], next: 1, bulletins: [Object.assign({}, BULLETINS.weekly, { t: now - BULLETINS.weekly.ago }), Object.assign({}, BULLETINS.patch, { t: now - BULLETINS.patch.ago })] };
    return w;
  }
  function ensure(w) { if (w && !w.intel) seed(w); return w; }
  function addBulletin(w, id) {
    ensure(w);
    const b = BULLETINS[id]; if (!b || w.intel.bulletins.some(x => x.id === id)) return;
    w.intel.bulletins.unshift(Object.assign({}, b, { t: Date.now() - b.ago, unread: true }));
  }

  // "Defanged" indicators (203.0.113[.]66, hxxp://...) and URLs turn back into the plain value.
  function norm(q) {
    let s = lc(q).replace(/\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\)/g, '.').replace(/\[:\]/g, ':').replace(/^hxxps?/, 'http').replace(/\s+/g, '');
    s = s.replace(/^[a-z]+:\/\//, '');
    if (/^[^@/]+@[^@/]+$/.test(s)) s = s.split('@')[1]; // an email address: look up its domain
    s = s.split(/[/?#]/)[0];
    if (!/^[0-9a-f]{32,64}$/.test(s)) s = s.replace(/:\d+$/, '');
    return s.replace(/\.$/, '');
  }
  const ip4 = s => { const m = String(s).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); return m && m.slice(1).every(x => +x <= 255) ? m.slice(1).map(Number) : null; };
  function typeOf(v) {
    if (ip4(v)) return 'ip';
    if (/^[0-9a-f]{64}$/.test(v)) return 'hash';
    if (/^[0-9a-f]{32}$|^[0-9a-f]{40}$/.test(v)) return 'oldhash';
    if (/^[^\/:*?"<>|]+\.(exe|dll|ps1|bat|cmd|js|vbs|scr|msi|zip|pdf|docx?|xlsx?|lnk|iso)$/.test(v)) return 'file';
    if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(v) && /[a-z]/.test(v.split('.').pop())) return 'domain';
    return '';
  }
  const priv = p => p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || p[0] === 127;
  // The database entry for a value, or a made-up "we know nothing" answer.
  function info(v) {
    v = norm(v);
    const type = typeOf(v);
    const hit = DB.find(e => e.value === v);
    if (hit) return Object.assign({}, hit);
    if (type === 'ip' && priv(ip4(v))) return { value: v, type, rep: 'Clean', score: 0, cat: 'Private address (inside a network)', owner: 'Not on the internet', first: null, last: null, related: [], tags: ['Private range'],
      note: '10.x, 172.16-31.x and 192.168.x addresses only exist inside networks, like our office (10.0.0.0/24). Look them up in your own tools instead: AD, DHCP or Defender\'s device list.' };
    if (type === 'domain' && /(^|\.)mochi\.local$/.test(v)) return { value: v, type, rep: 'Clean', score: 0, cat: 'Our own internal domain', owner: 'Mochi Co.', first: null, last: null, related: [], tags: ['Internal'], note: 'That\'s us! mochi.local is the company\'s Active Directory domain.' };
    if (type === 'ip' || type === 'domain' || type === 'hash') return { value: v, type, rep: 'Unknown', score: null, cat: 'No reports', owner: type === 'ip' ? 'Unknown' : '', first: null, last: null, related: [], tags: [],
      note: 'Nobody has reported this one. Unknown isn\'t the same as safe: it can mean it\'s brand new. Check where you saw it, and ask the SOC if you\'re unsure.' };
    return null;
  }
  // Clues from our own network: the Security log, email, the firewall, Defender's custom indicators.
  function seenIn(w, v) {
    const out = [];
    v = norm(v);
    const type = typeOf(v);
    if (type === 'ip' && w.events) {
      const ev = w.events.filter(e => e.d && e.d.ip === v);
      const fail = ev.filter(e => e.id === 4625).length, ok = ev.filter(e => e.id === 4624).length;
      if (fail || ok) out.push(`DC01 Security log: ${fail ? `${fail} failed sign-in${fail === 1 ? '' : 's'} (4625)` : ''}${fail && ok ? ' and ' : ''}${ok ? `${ok} successful sign-in${ok === 1 ? '' : 's'} (4624)` : ''} from this address.`);
    }
    if ((type === 'ip' || type === 'domain') && w.portal) {
      const m = w.portal.msgs.filter(x => type === 'ip' ? x.ip === v : (lc(x.from).endsWith('@' + v) || (x.links || []).some(l => lc(l.url).includes(v))));
      if (m.length) out.push(`Email: ${m.length} message${m.length === 1 ? '' : 's'} ${type === 'ip' ? 'sent from this address' : 'from or linking to this domain'} (like "${m[0].subject}").`);
    }
    if (type === 'ip' && w.fw && window.SEC.fwBlocks(w, v, 'in')) out.push('DC01\'s firewall already blocks this address (inbound).');
    if (type === 'ip' && w.fw && window.SEC.fwBlocks(w, v, 'out')) out.push('DC01\'s firewall already blocks this address (outbound).');
    const ind = indicator(w, v); if (ind) out.push(`Custom indicator: ${ind.action}.`);
    return out;
  }
  function lookup(w, q, by) {
    ensure(w);
    const v = norm(q);
    if (!v) return { error: 'empty' };
    const type = typeOf(v);
    if (type === 'oldhash') return { error: 'oldhash', value: v };
    if (type === 'file') return { error: 'file', value: v, hashes: DB.filter(e => e.names && e.names.includes(v)).map(e => e.value) };
    const r = info(v);
    if (!r) return { error: 'bad', value: v };
    w.intel.lookups = w.intel.lookups.filter(x => x.value !== r.value);
    w.intel.lookups.unshift({ value: r.value, type: r.type, rep: r.rep, t: Date.now() });
    w.intel.lookups.length = Math.min(w.intel.lookups.length, 12);
    stamp(w, 'intel:lookup:' + r.value, 'read', by || 'gui', r.rep);
    r.seen = seenIn(w, r.value);
    return r;
  }
  const indicator = (w, v) => (w.intel ? w.intel.indicators.find(i => i.value === norm(v)) : null) || null;
  // Defender for Endpoint style custom indicator. Returns { ok, ind } or { error }.
  function indicatorAdd(w, spec, by) {
    ensure(w);
    const v = norm(spec.value), type = spec.type || typeOf(v);
    if (!v) return { error: 'Type a value first.' };
    if (!ACTIONS[type]) return { error: 'Pick a type: IP address, Domain, or File hash.' };
    if (typeOf(v) === 'oldhash' && type === 'hash') return { error: 'That looks like an MD5 or SHA-1 hash. Use the SHA-256 hash (64 characters).' };
    if (typeOf(v) !== type) return { error: type === 'ip' ? 'That isn\'t an IPv4 address, like 203.0.113.66.' : type === 'domain' ? 'That isn\'t a domain name, like example.com.' : 'That isn\'t a SHA-256 hash (64 letters and numbers, 0-9 and a-f).' };
    if (type === 'ip' && priv(ip4(v))) return { error: 'That\'s a private address inside a network. Custom IP indicators only work for public internet addresses.' };
    const action = ACTIONS[type].includes(spec.action) ? spec.action : ACTIONS[type][0];
    if (indicator(w, v)) return { error: `There's already an indicator for ${v}. Delete it first if you want to change it.` };
    const ind = { id: 'ind' + (w.intel.next++), type, value: v, action, title: String(spec.title || '').trim() || `${action}: ${v.length > 24 ? v.slice(0, 16) + '...' : v}`, desc: String(spec.desc || '').trim(), created: Date.now(), by: 'Administrator' };
    w.intel.indicators.push(ind);
    stamp(w, 'ind:' + v, 'create', by || 'gui', action);
    return { ok: true, ind };
  }
  function indicatorRemove(w, v, by) {
    ensure(w); v = norm(v);
    const n = w.intel.indicators.length;
    w.intel.indicators = w.intel.indicators.filter(i => i.value !== v);
    if (w.intel.indicators.length !== n) { stamp(w, 'ind:' + v, 'delete', by || 'gui'); return true; }
    return false;
  }
  function readIndicators(w, by) { ensure(w); stamp(w, 'intel:indicators', 'read', by || 'gui'); }
  function readBulletin(w, id, by) { ensure(w); const b = w.intel.bulletins.find(x => x.id === id); if (!b) return null; b.unread = false; stamp(w, 'intel:bulletin:' + id, 'read', by || 'gui'); return b; }
  // Is this value blocked (Block execution / Block and remediate) by a custom indicator?
  const isBlocked = (w, v) => { const i = indicator(w, v); return !!(i && blocks(i.action)); };
  // Would this value be interrupted at all (blocked or warned)?
  const isStopped = (w, v) => { const i = indicator(w, v); return !!(i && (blocks(i.action) || i.action === 'Warn')); };
  const short = v => /^[0-9a-f]{64}$/.test(v) ? v.slice(0, 12) + '...' + v.slice(-4) : v;
  const nameOfHash = v => { const e = DB.find(x => x.value === v); return e && e.names ? e.names[0] : ''; };

  if (window.TOOLS && window.TOOLS.onEnsure) window.TOOLS.onEnsure(ensure);
  window.INTEL = { DB, HASH, TYPE_NAME, ACTIONS, BULLETINS, blocks, seed, ensure, addBulletin, norm, typeOf, info, seenIn, lookup, indicator, indicatorAdd, indicatorRemove, readIndicators, readBulletin, isBlocked, isStopped, short, nameOfHash };
})();
