// dns.js: DC01's DNS Server and DHCP Server roles (chapter 14, Network Administrator). The model behind DNS Manager
// (apps/dns.js) and the DHCP console (apps/dhcp.js), and the DnsServer / DhcpServer PowerShell modules.
// It only manages Mochi Co.'s own DNS zones and address pool.
//
// w.dns = { zones: [{ name, kind: 'Primary'|'Forwarder', ad, rev, rep, dyn, masters, recs: [{ name, type, data, ttl, ts }] }], fwd: [ip], gqbl: { enable, list } }
//   A record's name is relative to its zone ('@' is the zone itself). ts: 0 = static, otherwise when a computer registered it.
// w.dhcp = { scopes: [{ id, name, desc, start, end, mask, lease (ms, 0 = unlimited), state, excl: [[start, end]] }], opts, res, leases: [{ ip, mac, host, exp, live, res }], waiting: [{ host, mac }], bumped: [host] }
//   live: a device that is really still here. waiting: devices with no address (they gave themselves 169.254.x.x). bumped: live devices whose lease you deleted.
// Change log: 'dns:rec:<zone>:<name>:<type>' (create / delete / set), 'dns:zone:<zone>' (create / delete, and a read when you look at a zone),
// 'dns:gqbl' and 'dns:forwarders' (set), 'dns:server' (read); 'dhcp:scope:<id>' (set), 'dhcp:lease:<ip>' (delete), 'dhcp:excl:<start>-<end>' (create / delete), 'dhcp:scope' (read).
(function () {
  'use strict';
  const SEC = window.SEC;
  const DAY = 86400000, HOUR = 3600000, MIN = 60000;
  const lc = s => String(s == null ? '' : s).trim().toLowerCase();
  const stamp = (w, id, op, by, d) => SEC.stamp(w, id, op, by, d);
  const Z = 'mochi.local', MSDCS = '_msdcs.mochi.local', RZ = '0.0.10.in-addr.arpa', AUDIT = 'Microsoft-Windows-DNSServer/Audit', SCOPE = '10.0.0.0';
  const TYPES = { A: [1, 'Host (A)'], NS: [2, 'Name Server (NS)'], CNAME: [5, 'Alias (CNAME)'], SOA: [6, 'Start of Authority (SOA)'], PTR: [12, 'Pointer (PTR)'], MX: [15, 'Mail Exchanger (MX)'], TXT: [16, 'Text (TXT)'], AAAA: [28, 'IPv6 Host (AAAA)'], SRV: [33, 'Service Location (SRV)'] };
  const DC_GUID = '4f2c9a1e-7b3d-4e8a-9c61-2d5b7e0f3a18';

  // ---------------- addresses ----------------
  const ipNum = s => { const m = String(s == null ? '' : s).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; };
  const numIp = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const isIp = s => ipNum(s) != null;
  const inLan = s => { const n = ipNum(s); return n != null && n >= ipNum('10.0.0.1') && n <= ipNum('10.0.0.254'); };
  // Addresses that belong to something with a fixed (static) address: the gateway, DC01, every PC and laptop, Kali, the printer, the POS server.
  const STATIC = () => ['10.0.0.1', '10.0.0.50', '10.0.0.60', '10.0.0.70'].concat(Object.values(SEC.IP)).sort((a, b) => ipNum(a) - ipNum(b));
  const STATIC_NAME = ip => { const pc = Object.keys(SEC.IP).find(k => SEC.IP[k] === ip); return pc || { '10.0.0.1': 'the gateway', '10.0.0.50': 'Kali', '10.0.0.60': 'printer01', '10.0.0.70': 'the POS server' }[ip] || ip; };

  // ---------------- time spans (lease durations, TTLs) ----------------
  const pad2 = n => String(n).padStart(2, '0');
  function fmtSpan(ms) {
    if (!ms) return 'Unlimited';
    const s = Math.round(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (d ? d + '.' : '') + pad2(h) + ':' + pad2(m) + ':' + pad2(x);
  }
  const fmtTtl = sec => fmtSpan(sec * 1000).replace(/^Unlimited$/, '00:00:00');
  // '1.00:00:00', '08:00:00', '1' (one day, like TimeSpan.Parse), or a New-TimeSpan object. Returns ms, or null.
  function parseSpan(v) {
    if (v && typeof v === 'object' && v.__ms != null) return v.__ms;
    const s = String(v == null ? '' : v).trim();
    let m;
    if (/^\d+$/.test(s)) return +s * DAY;
    if ((m = s.match(/^(?:(\d+)\.)?(\d{1,2}):(\d{2})(?::(\d{2}))?$/))) return ((+m[1] || 0) * 86400 + +m[2] * 3600 + +m[3] * 60 + (+m[4] || 0)) * 1000;
    return null;
  }

  // ---------------- DNS ----------------
  const recId = (zn, name, type) => `dns:rec:${lc(zn)}:${lc(name)}:${type}`;
  const zones = w => (ensure(w), w.dns.zones);
  const zone = (w, n) => zones(w).find(z => z.name === lc(n).replace(/\.$/, '')) || null;
  // The zone a name lives in: the longest zone name it ends with.
  function zoneFor(w, n) {
    n = lc(n).replace(/\.$/, '');
    let best = null;
    for (const z of zones(w)) if ((n === z.name || n.endsWith('.' + z.name)) && (!best || z.name.length > best.name.length)) best = z;
    return best;
  }
  const relName = (n, zn) => { n = lc(n).replace(/\.$/, ''); return n === zn ? '@' : n.slice(0, -(zn.length + 1)); };
  const fqdn = (z, r) => (r.name === '@' ? '' : lc(r.name) + '.') + z.name;
  const revName = ip => ip.split('.').reverse().join('.') + '.in-addr.arpa';
  const dotted = s => { s = lc(s).replace(/\.$/, ''); return s ? s + '.' : ''; };
  // What a record's data looks like in DNS Manager and in Get-DnsServerResourceRecord's RecordData.
  function rdata(r) {
    if (r.type === 'SOA') { const p = r.data.split(/,\s*/); return `[${p[0].replace(/\D/g, '')}][${p[1]}][${p[2]}]`; }
    return r.data;
  }
  function sortRecs(rs) {
    const ord = ['SOA', 'NS', 'A', 'AAAA', 'CNAME', 'MX', 'SRV', 'PTR', 'TXT'];
    const key = r => r.name === '@' ? '' : lc(r.name);
    return rs.slice().sort((a, b) => { const ka = key(a), kb = key(b); if (ka !== kb) { const na = /^\d+$/.test(ka) && /^\d+$/.test(kb); return na ? +ka - +kb : ka.localeCompare(kb); } return ord.indexOf(a.type) - ord.indexOf(b.type); });
  }

  function seedDns(w) {
    const now = Date.now(), reg = h => now - h * HOUR;
    const soa = (n, ns) => ({ name: '@', type: 'SOA', data: `[${n}], ${ns}, hostmaster.mochi.local.`, ttl: 3600, ts: 0 });
    const nsr = { name: '@', type: 'NS', data: 'dc01.mochi.local.', ttl: 3600, ts: 0 };
    const srv = (name, port) => ({ name, type: 'SRV', data: `[0][100][${port}][dc01.mochi.local.]`, ttl: 600, ts: reg(5) });
    const st = (name, ip) => ({ name, type: 'A', data: ip, ttl: 3600, ts: 0 });
    const fwd = [soa(87, 'dc01.mochi.local.'), Object.assign({}, nsr), { name: '@', type: 'A', data: '10.0.0.10', ttl: 600, ts: reg(5) },
      srv('_gc._tcp', 3268), srv('_kerberos._tcp', 88), srv('_kpasswd._tcp', 464), srv('_ldap._tcp', 389), srv('_kerberos._udp', 88), srv('_kpasswd._udp', 464),
      { name: 'DomainDnsZones', type: 'A', data: '10.0.0.10', ttl: 600, ts: reg(5) }, { name: 'ForestDnsZones', type: 'A', data: '10.0.0.10', ttl: 600, ts: reg(5) },
      st('dc01', '10.0.0.10'), st('gateway', '10.0.0.1'), st('kali', '10.0.0.50'), st('printer01', '10.0.0.60'),
      { name: 'print', type: 'CNAME', data: 'printer01.mochi.local.', ttl: 3600, ts: 0 }];
    const rev = [soa(41, 'dc01.mochi.local.'), Object.assign({}, nsr), { name: '1', type: 'PTR', data: 'gateway.mochi.local.', ttl: 3600, ts: 0 }, { name: '10', type: 'PTR', data: 'dc01.mochi.local.', ttl: 3600, ts: 0 },
      { name: '50', type: 'PTR', data: 'kali.mochi.local.', ttl: 3600, ts: 0 }, { name: '60', type: 'PTR', data: 'printer01.mochi.local.', ttl: 3600, ts: 0 }];
    Object.keys(SEC.IP).filter(n => n !== 'DC01').forEach((n, i) => {
      const t = reg(2 + (i * 7) % 30);
      fwd.push({ name: n, type: 'A', data: SEC.IP[n], ttl: 1200, ts: t });
      rev.push({ name: SEC.IP[n].split('.')[3], type: 'PTR', data: lc(n) + '.mochi.local.', ttl: 1200, ts: t });
    });
    const ms = [soa(23, 'dc01.mochi.local.'), Object.assign({}, nsr), { name: DC_GUID, type: 'CNAME', data: 'dc01.mochi.local.', ttl: 600, ts: reg(5) },
      srv('_ldap._tcp.dc', 389), srv('_kerberos._tcp.dc', 88), srv('_ldap._tcp.gc', 3268), srv('_ldap._tcp.pdc', 389)];
    w.dns = {
      zones: [
        { name: MSDCS, kind: 'Primary', ad: true, rev: false, rep: 'Forest', dyn: 'Secure', recs: ms },
        { name: Z, kind: 'Primary', ad: true, rev: false, rep: 'Domain', dyn: 'Secure', recs: fwd },
        { name: RZ, kind: 'Primary', ad: true, rev: true, rep: 'Domain', dyn: 'Secure', recs: rev },
      ],
      fwd: ['1.1.1.1', '9.9.9.9'],
      gqbl: { enable: true, list: ['wpad', 'isatap'] },
    };
  }

  // DNS audit events (Applications and Services Logs > Microsoft > Windows > DNS-Server > Audit). Player changes are logged as Administrator.
  function audit(w, id, d, user, t) { if (w.events) SEC.addEvent(w, AUDIT, id, t || Date.now(), d, { user: 'MOCHI\\' + (user || 'Administrator') }); }
  const typeTxt = t => `${(TYPES[t] || [0])[0]} (${t})`;
  const auditOn = by => by && by !== 'story';

  function readZone(w, n, by) { ensure(w); stamp(w, 'dns:zone:' + lc(n).replace(/\.$/, ''), 'read', by || 'gui'); }
  function readServer(w, by) { ensure(w); stamp(w, 'dns:server', 'read', by || 'gui'); }

  // Normalizes a record name typed by a person: 'pos', 'pos.mochi.local', '@', '' (same as parent).
  function cleanName(z, name) {
    let n = String(name == null ? '' : name).trim().replace(/\.$/, '');
    if (lc(n) === z.name) return '@';
    if (lc(n).endsWith('.' + z.name)) n = n.slice(0, -(z.name.length + 1));
    return n === '' ? '@' : n;
  }
  const NAME_RE = /^[A-Za-z0-9_]([A-Za-z0-9_-]*[A-Za-z0-9_])?(\.[A-Za-z0-9_]([A-Za-z0-9_-]*[A-Za-z0-9_])?)*$/;

  // spec: { name, type, data, ttl, ptr }. Returns { ok, rec, ptr, warn } or { error, code }.
  function addRecord(w, zn, spec, by) {
    ensure(w);
    const z = zone(w, zn);
    if (!z) return { error: `The zone ${zn} was not found on server DC01.`, code: 'ObjectNotFound' };
    if (z.kind !== 'Primary') return { error: `${z.name} is a conditional forwarder. It has no records of its own.`, code: 'InvalidOperation' };
    const name = cleanName(z, spec.name);
    if (name !== '@' && (!NAME_RE.test(name) || name.length > 63 && !name.includes('.'))) return { error: `"${spec.name}" isn't a valid name. Use letters, numbers and hyphens, like pos.`, code: 'InvalidArgument' };
    const type = String(spec.type || 'A').toUpperCase();
    if (!TYPES[type] || type === 'SOA') return { error: `Record type ${type} isn't supported here.`, code: 'InvalidArgument' };
    let data = String(spec.data == null ? '' : spec.data).trim();
    if (type === 'A') { if (!isIp(data)) return { error: `"${data}" isn't a valid IPv4 address. It looks like 10.0.0.70.`, code: 'InvalidArgument' }; data = numIp(ipNum(data)); }
    else if (type === 'CNAME' || type === 'PTR' || type === 'NS') {
      if (!data) return { error: 'Type the full name of the target, like printer01.mochi.local.', code: 'InvalidArgument' };
      if (isIp(data)) return { error: `A ${type} record points at a name, not an address. For an address, make a Host (A) record.`, code: 'InvalidArgument' };
      if (!/\./.test(data.replace(/\.$/, ''))) data += '.' + Z;
      data = dotted(data);
    }
    const same = z.recs.filter(r => lc(r.name) === lc(name));
    if (type === 'CNAME' && same.length) return { error: `Failed to create resource record ${name} in zone ${z.name} on server DC01: an alias (CNAME) can't share its name with other records. There's already a ${same[0].type} record called ${name}.`, code: 'ResourceExists' };
    if (type !== 'CNAME' && same.some(r => r.type === 'CNAME')) return { error: `Failed to create resource record ${name} in zone ${z.name} on server DC01: ${name} is already an alias (CNAME). Delete the alias first.`, code: 'ResourceExists' };
    if (same.some(r => r.type === type && lc(r.data) === lc(data))) return { error: `Failed to create resource record ${name} in zone ${z.name} on server DC01: the record already exists.`, code: 'ResourceExists' };
    const rec = { name, type, data, ttl: +spec.ttl > 0 ? +spec.ttl : 3600, ts: 0 };
    z.recs.push(rec);
    stamp(w, recId(z.name, name, type), 'create', by || 'gui', data);
    if (auditOn(by)) audit(w, 515, { type: typeTxt(type), name: fqdn(z, rec), ttl: rec.ttl, rdata: rdata(rec), zone: z.name });
    const out = { ok: true, rec };
    if (type === 'A' && spec.ptr) {
      const rz = zoneFor(w, revName(data));
      if (!rz || rz.kind !== 'Primary' || !rz.rev) out.warn = 'The associated pointer (PTR) record cannot be created, probably because the referenced reverse lookup zone cannot be found.';
      else { const p = addRecord(w, rz.name, { name: relName(revName(data), rz.name), type: 'PTR', data: fqdn(z, rec) + '.', ttl: rec.ttl }, by); if (p.ok) out.ptr = p.rec; }
    }
    return out;
  }
  // Deletes one record (the GUI way). Returns true if it was there.
  function removeRec(w, zn, rec, by) {
    ensure(w);
    const z = zone(w, zn); if (!z || !z.recs.includes(rec) || rec.type === 'SOA') return false;
    z.recs = z.recs.filter(r => r !== rec);
    stamp(w, recId(z.name, rec.name, rec.type), 'delete', by || 'gui', rec.data);
    if (auditOn(by)) audit(w, 516, { type: typeTxt(rec.type), name: fqdn(z, rec), rdata: rdata(rec), zone: z.name });
    return true;
  }
  // The PowerShell way: every record with this name and type (and data, if given). Returns how many went.
  function removeRecords(w, zn, name, type, data, by) {
    const z = zone(w, zn); if (!z) return 0;
    const n = cleanName(z, name), T = String(type || '').toUpperCase();
    const want = data == null ? null : [].concat(data).map(x => isIp(x) ? numIp(ipNum(x)) : dotted(x));
    const hit = z.recs.filter(r => lc(r.name) === lc(n) && r.type === T && r.type !== 'SOA' && (!want || want.some(x => lc(x) === lc(r.data) || lc(x) === lc(rdata(r)))));
    hit.forEach(r => removeRec(w, z.name, r, by));
    return hit.length;
  }
  // Changes a Host (A) record's address (DNS Manager's Properties box). ptr: also move its PTR record.
  function setA(w, zn, rec, ip, ptr, by) {
    ensure(w);
    const z = zone(w, zn); if (!z || !z.recs.includes(rec) || rec.type !== 'A') return { error: 'That record is gone.' };
    if (!isIp(ip)) return { error: `"${ip}" isn't a valid IPv4 address.` };
    ip = numIp(ipNum(ip));
    if (ip === rec.data) return { ok: true };
    const old = rec.data;
    if (ptr) { const rz = zoneFor(w, revName(old)); if (rz && rz.rev) removeRecords(w, rz.name, relName(revName(old), rz.name), 'PTR', fqdn(z, rec), by); }
    rec.data = ip; rec.ts = 0;
    stamp(w, recId(z.name, rec.name, 'A'), 'set', by || 'gui', ip);
    if (ptr) { const rz = zoneFor(w, revName(ip)); if (rz && rz.rev) addRecord(w, rz.name, { name: relName(revName(ip), rz.name), type: 'PTR', data: fqdn(z, rec) + '.' }, by); }
    return { ok: true };
  }
  function addCondFwd(w, name, masters, by) {
    ensure(w);
    const n = lc(name).replace(/\.$/, '');
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(n)) return { error: `"${name}" isn't a valid DNS domain name.` };
    if (zone(w, n)) return { error: `The zone ${n} already exists.` };
    const ms = [].concat(masters).map(String).filter(isIp);
    if (!ms.length) return { error: 'Give at least one IP address of the DNS server to forward to (-MasterServers).' };
    const z = { name: n, kind: 'Forwarder', ad: true, rev: false, rep: 'Domain', dyn: 'None', masters: ms, recs: [] };
    w.dns.zones.push(z);
    stamp(w, 'dns:zone:' + n, 'create', by || 'gui', 'Forwarder');
    return { ok: true, zone: z };
  }
  function removeZone(w, name, by) {
    ensure(w);
    const z = zone(w, name); if (!z) return false;
    w.dns.zones = w.dns.zones.filter(x => x !== z);
    stamp(w, 'dns:zone:' + z.name, 'delete', by || 'gui', z.kind);
    return true;
  }
  // Global query block list: names the server refuses to answer (wpad and isatap by default), in every zone it hosts.
  function setGqbl(w, spec, by) {
    ensure(w);
    const g = w.dns.gqbl;
    if (spec.enable != null) g.enable = !!spec.enable;
    if (spec.list != null) g.list = [].concat(spec.list).map(lc).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
    stamp(w, 'dns:gqbl', 'set', by || 'gui', `${g.enable ? 'on' : 'off'}: ${g.list.join(',')}`);
    if (auditOn(by)) {
      if (spec.list != null) audit(w, 541, { setting: 'GlobalQueryBlockList', scope: '.', value: g.list.join(',') });
      if (spec.enable != null) audit(w, 541, { setting: 'EnableGlobalQueryBlockList', scope: '.', value: g.enable ? '1' : '0' });
    }
  }
  const gqblBlocks = (w, rel) => w.dns.gqbl.enable && w.dns.gqbl.list.includes(lc(rel).split('.')[0]);
  function setForwarders(w, list, by) {
    ensure(w);
    const ips = [].concat(list).map(String).filter(isIp).filter((x, i, a) => a.indexOf(x) === i);
    w.dns.fwd = ips;
    stamp(w, 'dns:forwarders', 'set', by || 'gui', ips.join(','));
    return ips;
  }

  // A conditional forwarder hands every question about its domain to another DNS server, and trusts the answer.
  // The only one in this story points at an attacker's server, which answers everything with its fake site.
  const FORWARD_ANSWER = { '203.0.113.53': '203.0.113.81' };
  // Looks a name or address up the way DC01's DNS Server would. by: who is asking (the read is stamped on the zone).
  // Returns { name, answers: [{ name, type, ttl, data }], auth, zone } or { error: 'NXDOMAIN'|'NODATA', name, blocked, auth, zone }.
  function resolve(w, q, type, by) {
    ensure(w);
    let n = lc(q).replace(/\.$/, '');
    if (!n) return { error: 'NXDOMAIN', name: '' };
    let T = String(type || '').toUpperCase();
    if (isIp(n)) { n = revName(numIp(ipNum(n))); T = 'PTR'; }
    else if (!n.includes('.')) n += '.' + Z; // the DNS suffix search list
    if (!T) T = /\.in-addr\.arpa$/.test(n) ? 'PTR' : 'A';
    const z = zoneFor(w, n);
    if (z && z.kind === 'Forwarder') {
      stamp(w, 'dns:zone:' + z.name, 'read', by || 'gui');
      const ip = FORWARD_ANSWER[z.masters[0]] || null;
      if (!ip || T !== 'A') return { error: 'NXDOMAIN', name: n, auth: false, zone: z.name, via: z.masters[0] };
      return { name: n, answers: [{ name: n, type: 'A', ttl: 300, data: ip }], auth: false, zone: z.name, via: z.masters[0] };
    }
    if (z) {
      readZone(w, z.name, by);
      const rel = relName(n, z.name);
      if (gqblBlocks(w, rel)) return { error: 'NXDOMAIN', name: n, blocked: true, auth: true, zone: z.name };
      const answers = [];
      let cur = n, zz = z;
      for (let hop = 0; hop < 8 && zz && zz.kind === 'Primary'; hop++) {
        const rr = relName(cur, zz.name), at = zz.recs.filter(r => lc(r.name) === rr);
        if (!at.length) break;
        const cn = at.find(r => r.type === 'CNAME');
        if (cn && T !== 'CNAME') { answers.push({ name: cur, type: 'CNAME', ttl: cn.ttl, data: cn.data.replace(/\.$/, '') }); cur = lc(cn.data).replace(/\.$/, ''); zz = zoneFor(w, cur); continue; }
        at.filter(r => T === 'ANY' || r.type === T).forEach(r => answers.push({ name: cur, type: r.type, ttl: r.ttl, data: r.type === 'A' ? r.data : rdata(r).replace(/\.$/, '') }));
        break;
      }
      if (!answers.length) {
        const exists = z.recs.some(r => lc(r.name) === rel || lc(r.name).endsWith('.' + rel)) || rel === '@';
        return { error: exists ? 'NODATA' : 'NXDOMAIN', name: n, auth: true, zone: z.name };
      }
      return { name: n, answers, auth: true, zone: z.name };
    }
    // Not ours: DC01 asks its forwarders (1.1.1.1, 9.9.9.9). The internet's names come from the same list Kali uses.
    if (T === 'PTR') return { error: 'NXDOMAIN', name: n, auth: false };
    if (!w.dns.fwd.length) return { error: 'SERVFAIL', name: n, auth: false };
    let ip = null;
    try { ip = window.KALI && w.kali ? window.KALI.dnsA(w, n) : null; } catch (e) { ip = null; }
    if (!ip || inLan(ip)) return { error: 'NXDOMAIN', name: n, auth: false };
    return { name: n, answers: [{ name: n, type: 'A', ttl: 300, data: ip }], auth: false };
  }
  // For Kali (it uses DC01 as its DNS server). Returns { ip, over } or null: over = answer this before anything else.
  function kaliA(w, n) {
    if (!w || !w.dns) return null;
    n = lc(n).replace(/\.$/, ''); if (!n || isIp(n)) return null;
    if (!n.includes('.')) n += '.' + Z;
    const z = zoneFor(w, n);
    if (!z) return null;
    if (z.kind === 'Forwarder') return { ip: FORWARD_ANSWER[z.masters[0]] || null, over: true };
    const rel = relName(n, z.name);
    if (gqblBlocks(w, rel)) return { ip: null, over: true };
    let cur = rel, zz = z;
    for (let hop = 0; hop < 8; hop++) {
      const at = zz.recs.filter(r => lc(r.name) === cur);
      const a = at.find(r => r.type === 'A'); if (a) return { ip: a.data };
      const cn = at.find(r => r.type === 'CNAME'); if (!cn) return null;
      const t = lc(cn.data).replace(/\.$/, ''); zz = zoneFor(w, t); if (!zz || zz.kind !== 'Primary') return null; cur = relName(t, zz.name);
    }
    return null;
  }
  function kaliPTR(w, ip) {
    if (!w || !w.dns || !isIp(ip)) return null;
    const n = revName(numIp(ipNum(ip))), z = zoneFor(w, n);
    if (!z || !z.rev) return null;
    const p = z.recs.find(r => r.type === 'PTR' && lc(r.name) === relName(n, z.name));
    return p ? lc(p.data).replace(/\.$/, '') : null;
  }
  // Every record at a name (the checks use this).
  const recsAt = (w, zn, name) => { const z = zone(w, zn); return z ? z.recs.filter(r => lc(r.name) === lc(name)) : []; };

  // ---------------- DHCP ----------------
  // [last octet, host name, live?, reserved?] The pool is 10.0.0.80-110 (31 addresses); 10.0.0.20-79 is excluded because PCs and servers have fixed addresses there.
  const LEASES = [
    [80, 'TILL-01', 1, 1], [81, 'TILL-02', 1], [83, 'KITCHEN-KDS', 1], [86, 'Kiwi-Pixel', 1], [87, 'Marsha-iPhone', 1], [88, 'MENUBOARD-01', 1], [89, 'MENUBOARD-02', 1],
    [91, 'Biscuit-Galaxy', 1], [94, 'Pip-iPhone', 1], [96, 'SCALE-BAKERY', 1], [97, 'Sprout-iPhone', 1], [100, 'Dumpling-Pixel', 1], [102, 'Saffron-Pixel', 1],
    [103, 'Noodle-iPhone', 1], [105, 'Jelly-Galaxy', 1], [107, 'Hazel-iPhone', 1], [108, 'Toffee-iPhone', 1], [109, 'Mocha-iPhone', 1], [110, 'Bun-Galaxy', 1],
  ];
  // Devices that left but still hold an address (chapter 14, ticket 1041): [last octet, host name, hours ago they got it]
  const STALE = [[82, 'POPUP-READER-01', 50], [84, 'POPUP-READER-02', 50], [85, 'POPUP-READER-03', 50], [90, 'POPUP-READER-04', 49], [92, 'POPUP-READER-05', 49],
    [93, 'Waffles-iPhone', 130], [95, 'POPUP-READER-06', 49], [98, 'POPUP-READER-07', 49], [99, 'OVEN-TECH-LAPTOP', 145], [101, 'POPUP-READER-08', 48],
    [104, 'POPUP-READER-09', 48], [106, 'POPUP-READER-10', 48]];
  function macFor(name) {
    let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const b = [0, 1, 2, 3, 4, 5].map(i => (h >>> (i * 5)) & 255);
    const oui = /^TILL/.test(name) ? [0x00, 0x1b, 0x4f] : /^POPUP/.test(name) ? [0x58, 0xe6, 0xba] : /^(KITCHEN|MENUBOARD|SCALE)/.test(name) ? [0xb8, 0x27, 0xeb] : /^DELIVERY/.test(name) ? [0x28, 0x16, 0xa8] : [(b[0] & 0xfc) | 0x02, b[1], b[2]]; // phones use private (random) MACs
    return oui.concat([b[3], b[4], b[5] ^ 0x5a]).map(x => x.toString(16).padStart(2, '0')).join('-');
  }
  function seedDhcp(w) {
    const now = Date.now();
    w.dhcp = {
      scopes: [{ id: SCOPE, name: 'Mochi Co LAN', desc: 'Front counter, kitchen, phones and gadgets', start: '10.0.0.20', end: '10.0.0.110', mask: '255.255.255.0', lease: 8 * DAY, state: 'Active', excl: [['10.0.0.20', '10.0.0.79']] }],
      opts: [[3, 'Router', '10.0.0.1'], [6, 'DNS Servers', '10.0.0.10'], [15, 'DNS Domain Name', 'mochi.local']],
      res: [{ ip: '10.0.0.80', mac: macFor('TILL-01'), name: 'TILL-01', desc: 'Front counter till 1: card terminals look for it here' }],
      leases: LEASES.map(([o, host, , r], i) => ({ ip: '10.0.0.' + o, mac: macFor(host), host, exp: r ? 0 : now + 4 * DAY + ((i * 37) % 90) * HOUR, live: true, res: !!r })),
      waiting: [], bumped: [],
    };
  }
  function ensure(w) {
    if (!w) return w;
    if (!w.dns) seedDns(w);
    if (!w.dhcp) seedDhcp(w);
    return w;
  }
  function seed(w) { seedDns(w); seedDhcp(w); return w; }

  const scope = (w, id) => (ensure(w), w.dhcp.scopes.find(s => s.id === (id == null ? SCOPE : String(id).trim())) || null);
  // The addresses this scope hands out: the range, minus the exclusions.
  function pool(s) {
    const out = [], a = ipNum(s.start), b = ipNum(s.end);
    for (let n = a; n <= b; n++) { const ip = numIp(n); if (!s.excl.some(([x, y]) => n >= ipNum(x) && n <= ipNum(y))) out.push(ip); }
    return out;
  }
  const leasesOf = (w, s) => (ensure(w), w.dhcp.leases.filter(L => { const n = ipNum(L.ip); return !s || (n >= ipNum('10.0.0.1') && n <= ipNum('10.0.0.254')); }).sort((a, b) => ipNum(a.ip) - ipNum(b.ip)));
  function stats(w, s) {
    s = s || scope(w);
    const p = pool(s), used = new Set(w.dhcp.leases.map(L => L.ip));
    const inUse = p.filter(ip => used.has(ip)).length, reserved = w.dhcp.res.length;
    const resIdle = w.dhcp.res.filter(r => !used.has(r.ip) && p.includes(r.ip)).length;
    const free = p.length - inUse - resIdle;
    return { total: p.length, inUse, free, reserved, pct: p.length ? Math.round(inUse / p.length * 1000) / 10 : 0 };
  }
  // Devices waiting for an address get one as soon as one is free (Windows asks again every 5 minutes; here it's right away).
  function grant(w) {
    const d = w.dhcp, s = d.scopes[0], got = [];
    if (!s || s.state !== 'Active') return got;
    for (const dev of d.waiting.slice()) {
      const used = new Set(d.leases.map(L => L.ip));
      const r = d.res.find(x => lc(x.mac) === lc(dev.mac));
      let ip = r && !used.has(r.ip) ? r.ip : null;
      if (!ip) ip = pool(s).find(x => !used.has(x) && !d.res.some(y => y.ip === x)) || null;
      if (!ip) break;
      d.leases.push({ ip, mac: dev.mac, host: dev.host, exp: r ? 0 : (s.lease ? Date.now() + s.lease : 0), live: true, res: !!r });
      d.waiting = d.waiting.filter(x => x !== dev);
      got.push({ host: dev.host, ip });
    }
    return got;
  }
  function readScope(w, by) { ensure(w); stamp(w, 'dhcp:scope', 'read', by || 'gui'); }
  function removeLease(w, ip, by) {
    ensure(w);
    const d = w.dhcp, L = d.leases.find(x => x.ip === String(ip).trim());
    if (!L) return false;
    d.leases = d.leases.filter(x => x !== L);
    stamp(w, 'dhcp:lease:' + L.ip, 'delete', by || 'gui', L.host);
    if (L.live) { if (!d.bumped.includes(L.host)) d.bumped.push(L.host); if (!d.waiting.some(x => x.host === L.host)) d.waiting.push({ host: L.host, mac: L.mac }); }
    grant(w);
    return true;
  }
  // spec: { start, end, lease (ms, 0 = unlimited), name, desc, state }. Returns { ok } or { error }.
  function setScope(w, id, spec, by) {
    const s = scope(w, id); if (!s) return { error: `Failed to get scope ${id} on DHCP server DC01. The specified DHCP scope does not exist.` };
    const start = spec.start != null ? String(spec.start).trim() : s.start, end = spec.end != null ? String(spec.end).trim() : s.end;
    if (!inLan(start) || !inLan(end)) return { error: 'The range must stay inside the subnet 10.0.0.0/24: from 10.0.0.1 to 10.0.0.254.' };
    if (ipNum(start) > ipNum(end)) return { error: 'The start address must come before the end address.' };
    let lease = s.lease;
    if (spec.lease !== undefined) { lease = spec.lease; if (lease == null || lease < 0 || (lease && lease < MIN)) return { error: 'The lease duration must be at least 1 minute (or Unlimited).' }; }
    const state = spec.state != null ? (/^inactive$/i.test(spec.state) ? 'Inactive' : /^active$/i.test(spec.state) ? 'Active' : null) : s.state;
    if (!state) return { error: 'State must be Active or InActive.' };
    const changed = [];
    if (start !== s.start || end !== s.end) changed.push(`range ${start}-${end}`);
    if (lease !== s.lease) changed.push('lease ' + fmtSpan(lease));
    if (state !== s.state) changed.push(state);
    if (spec.name != null && String(spec.name) !== s.name) changed.push('name');
    if (spec.desc != null && String(spec.desc) !== s.desc) changed.push('description');
    Object.assign(s, { start: numIp(ipNum(start)), end: numIp(ipNum(end)), lease, state });
    if (spec.name != null) s.name = String(spec.name);
    if (spec.desc != null) s.desc = String(spec.desc);
    if (changed.length) stamp(w, 'dhcp:scope:' + s.id, 'set', by || 'gui', changed.join(', '));
    grant(w);
    return { ok: true };
  }
  function addExcl(w, id, a, b, by) {
    const s = scope(w, id); if (!s) return { error: `The DHCP scope ${id} does not exist.` };
    if (!isIp(a) || !isIp(b)) return { error: 'Type a start and end IP address.' };
    a = numIp(ipNum(a)); b = numIp(ipNum(b));
    if (ipNum(a) > ipNum(b)) return { error: 'The start address must come before the end address.' };
    if (ipNum(a) < ipNum(s.start) || ipNum(b) > ipNum(s.end)) return { error: `The exclusion must be inside the scope's range (${s.start} - ${s.end}).` };
    if (s.excl.some(([x, y]) => ipNum(a) <= ipNum(y) && ipNum(b) >= ipNum(x))) return { error: 'The specified range overlaps an existing exclusion range.' };
    s.excl.push([a, b]); s.excl.sort((x, y) => ipNum(x[0]) - ipNum(y[0]));
    stamp(w, `dhcp:excl:${a}-${b}`, 'create', by || 'gui');
    return { ok: true };
  }
  function removeExcl(w, id, a, b, by) {
    const s = scope(w, id); if (!s) return false;
    const e = s.excl.find(([x, y]) => x === String(a).trim() && y === String(b).trim()); if (!e) return false;
    s.excl = s.excl.filter(x => x !== e);
    stamp(w, `dhcp:excl:${e[0]}-${e[1]}`, 'delete', by || 'gui');
    grant(w);
    return true;
  }
  // Pool addresses that belong to something with a fixed address (a conflict waiting to happen).
  const clashes = (w, s) => { s = s || scope(w); const p = new Set(pool(s)); return STATIC().filter(ip => p.has(ip)); };

  // ---------------- event templates ----------------
  if (!SEC.LOGS.services.includes(AUDIT)) SEC.LOGS.services.push(AUDIT);
  const DNS_SRC = 'Microsoft-Windows-DNSServer';
  Object.assign(SEC.EVT, {
    515: { log: AUDIT, src: DNS_SRC, level: 'Information', task: 'Record create', title: 'A resource record was created.',
      msg: d => `A resource record of type ${d.type}, name ${d.name}, TTL ${d.ttl} and RDATA ${d.rdata} was created in scope ${d.scope || 'Default'} of zone ${d.zone}.` },
    516: { log: AUDIT, src: DNS_SRC, level: 'Information', task: 'Record delete', title: 'A resource record was deleted.',
      msg: d => `A resource record of type ${d.type}, name ${d.name} and RDATA ${d.rdata} was deleted from scope ${d.scope || 'Default'} of zone ${d.zone}.` },
    541: { log: AUDIT, src: DNS_SRC, level: 'Information', task: 'Server setting', title: 'A server setting was changed.',
      msg: d => `The setting ${d.setting} on scope ${d.scope} has been set to ${d.value}.` },
    1020: { log: 'System', src: 'Microsoft-Windows-DHCP-Server', level: 'Warning', task: '(0)', title: 'Scope is nearly full.',
      msg: d => `Scope, ${d.scope}, is ${d.pct} percent full with only ${d.left} IP addresses remaining.` },
  });
  if (!SEC.EVT[5137]) SEC.EVT[5137] = { log: 'Security', task: 'Directory Service Changes', kw: 'Audit Success', title: 'A directory service object was created.',
    msg: d => `A directory service object was created.

Subject:
	Security ID:		MOCHI\\${d.subj}
	Account Name:		${d.subj}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x0'}

Directory Service:
	Name:	mochi.local
	Type:	Active Directory Domain Services

Object:
	DN:	${d.dn}
	GUID:	{${d.guid}}
	Class:	${d.cls}

Operation:
	Correlation ID:	{${d.corr}}
	Application Correlation ID:	-` };

  // ================================================================
  // PowerShell: the DnsServer and DhcpServer modules, plus nslookup and ipconfig
  // ================================================================
  const PSX = window.PS && window.PS.lib;
  if (PSX) {
    const { def, P, PSError, hide, list, str, isObj } = PSX;
    const W = ctx => ensure(SEC.ensure(ctx.w));
    const tok = t => !t ? '' : t.t === 'word' || t.t === 'str' ? String(t.v) : t.t === 'num' ? String(t.v) : t.t === 'param' ? '-' + t.name : t.t === 'assign' ? '=' : '';
    const needZone = (w, n) => {
      if (n == null || n === '') throw new PSError('Say which zone: -ZoneName mochi.local', 'InvalidArgument', `Zones on DC01: ${zones(w).map(z => z.name).join(', ')}`);
      const z = zone(w, str(n));
      if (!z) throw new PSError(`Failed to get the zone information for ${str(n)} on server DC01.`, 'ObjectNotFound', `Zones on DC01: ${zones(w).map(z => z.name).join(', ')}`);
      return z;
    };
    const TTL = s => { const ms = parseSpan(s); return ms ? Math.round(ms / 1000) : null; };

    // ---------- zones ----------
    const AUTO = [['0.in-addr.arpa', true], ['127.in-addr.arpa', true], ['255.in-addr.arpa', true], ['TrustAnchors', false]];
    function zoneObj(z) {
      const v = { ZoneName: z.name, ZoneType: z.kind, IsAutoCreated: false, IsDsIntegrated: z.ad, IsReverseLookupZone: z.rev, IsSigned: z.kind === 'Primary' ? false : null, DynamicUpdate: z.dyn, ReplicationScope: z.rep };
      if (z.kind === 'Forwarder') v.MasterServers = z.masters.slice();
      hide(v, '__zone', z.name); hide(v, '__type', 'DnsServerZone'); hide(v, '__table', ['ZoneName', 'ZoneType', 'IsAutoCreated', 'IsDsIntegrated', 'IsReverseLookupZone', 'IsSigned']);
      return v;
    }
    def('Get-DnsServerZone', { params: { Name: P('string', 0), ComputerName: P('string') },
      syn: 'Get-DnsServerZone [[-Name] <zone>]', desc: 'Lists the DNS zones DC01 hosts: forward zones (names to addresses), reverse zones (addresses to names), and conditional forwarders.',
      ex: ['Get-DnsServerZone', 'Get-DnsServerZone -Name mochi.local | Format-List *', "Get-DnsServerZone | Where-Object ZoneType -eq 'Forwarder'"],
      run: (ctx, a) => {
        const w = W(ctx); readServer(w, 'ps');
        if (a.Name) { const z = zone(w, a.Name); if (!z) throw new PSError(`Failed to get the zone information for ${a.Name} on server DC01.`, 'ObjectNotFound', 'Get-DnsServerZone with no name lists them all.'); readZone(w, z.name, 'ps'); return [zoneObj(z)]; }
        const auto = AUTO.map(([n, rev]) => { const v = { ZoneName: n, ZoneType: 'Primary', IsAutoCreated: rev, IsDsIntegrated: !rev, IsReverseLookupZone: rev, IsSigned: false }; hide(v, '__table', ['ZoneName', 'ZoneType', 'IsAutoCreated', 'IsDsIntegrated', 'IsReverseLookupZone', 'IsSigned']); hide(v, '__type', 'DnsServerZone'); return v; });
        const ours = zones(w).map(zoneObj);
        const all = ours.concat(auto).sort((x, y) => x.ZoneName.localeCompare(y.ZoneName));
        // same shape for every row so it prints as one table
        return all.map(v => { const o = { ZoneName: v.ZoneName, ZoneType: v.ZoneType, IsAutoCreated: v.IsAutoCreated, IsDsIntegrated: v.IsDsIntegrated, IsReverseLookupZone: v.IsReverseLookupZone, IsSigned: v.IsSigned };
          hide(o, '__zone', v.ZoneName); hide(o, '__type', 'DnsServerZone'); hide(o, '__table', Object.keys(o)); return o; });
      } });
    def('Remove-DnsServerZone', { params: { Name: P('string', 0), Force: P('switch'), PassThru: P('switch'), InputObject: P('any'), ComputerName: P('string') }, pipe: 'InputObject',
      syn: 'Remove-DnsServerZone [-Name] <zone> [-Force]', desc: 'Deletes a zone or a conditional forwarder from DC01 (and from Active Directory, if it is stored there). Careful: deleting mochi.local would break the whole domain.',
      ex: ['Remove-DnsServerZone -Name sugarsupply.example -Force'],
      run: async (ctx, a) => {
        const w = W(ctx);
        const n = a.Name || (isObj(a.InputObject) ? (a.InputObject.__zone || a.InputObject.ZoneName) : a.InputObject);
        if (!n) throw new PSError('Say which zone: Remove-DnsServerZone -Name <zone> -Force', 'InvalidArgument');
        const z = zone(w, str(n));
        if (!z) throw new PSError(`Failed to get the zone information for ${str(n)} on server DC01.`, 'ObjectNotFound', 'Get-DnsServerZone lists the zones.');
        if (!a.Force && !(await ctx.confirm(a, 'Remove', `Removing zone ${z.name} from DC01 server. Do you want to continue?`))) return [];
        removeZone(w, z.name, 'ps');
        return a.PassThru ? [zoneObj(z)] : [];
      } });
    def('Add-DnsServerConditionalForwarderZone', { params: { Name: P('string', 0), MasterServers: P('list', 1), ReplicationScope: P('string'), PassThru: P('switch'), ComputerName: P('string') },
      syn: 'Add-DnsServerConditionalForwarderZone [-Name] <domain> [-MasterServers] <ip> [-ReplicationScope Domain]', desc: 'Sends every question about one domain to a DNS server you choose. Handy for a partner\'s private network, dangerous if it points at the wrong server.',
      ex: ['Add-DnsServerConditionalForwarderZone -Name partner.example -MasterServers 198.51.100.10 -ReplicationScope Domain'],
      run: (ctx, a) => {
        const w = W(ctx); if (!a.Name) throw new PSError('Say which domain: -Name partner.example', 'InvalidArgument');
        const r = addCondFwd(w, a.Name, list(a.MasterServers).map(str), 'ps');
        if (r.error) throw new PSError(r.error, 'InvalidArgument');
        return a.PassThru ? [zoneObj(r.zone)] : [];
      } });

    // ---------- records ----------
    function recObj(z, r) {
      const v = { DistinguishedName: `DC=${r.name},DC=${z.name},cn=MicrosoftDNS,DC=${z.rep === 'Forest' ? 'ForestDnsZones' : 'DomainDnsZones'},DC=mochi,DC=local`, HostName: r.name, RecordClass: 'IN',
        RecordData: rdata(r), RecordType: r.type, Timestamp: r.ts ? new Date(r.ts) : null, TimeToLive: fmtTtl(r.ttl), Type: (TYPES[r.type] || [0])[0] };
      hide(v, '__rec', [z.name, r.name, r.type, r.data]); hide(v, '__type', 'DnsServerResourceRecord'); hide(v, '__table', ['HostName', 'RecordType', 'Type', 'Timestamp', 'TimeToLive', 'RecordData']);
      return v;
    }
    def('Get-DnsServerResourceRecord', { params: { ZoneName: P('string', 0), Name: P('string', 1), RRType: P('string'), Node: P('switch'), ComputerName: P('string') },
      syn: 'Get-DnsServerResourceRecord [-ZoneName] <zone> [[-Name] <name>] [-RRType A|CNAME|PTR|SRV|NS|SOA]',
      desc: 'Lists the records in a zone: Host (A) records turn names into addresses, Alias (CNAME) records point one name at another, Pointer (PTR) records turn addresses back into names.',
      ex: ['Get-DnsServerResourceRecord -ZoneName mochi.local', 'Get-DnsServerResourceRecord -ZoneName mochi.local -Name pos', 'Get-DnsServerResourceRecord -ZoneName 0.0.10.in-addr.arpa -RRType Ptr', "Get-DnsServerResourceRecord -ZoneName mochi.local -RRType A | Where-Object RecordData -like '10.0.0.7*'"],
      run: (ctx, a) => {
        const w = W(ctx), z = needZone(w, a.ZoneName);
        readZone(w, z.name, 'ps');
        let rs = z.recs;
        if (a.Name != null && a.Name !== '') { const n = cleanName(z, a.Name); rs = rs.filter(r => lc(r.name) === lc(n)); }
        if (a.RRType) { const T = String(a.RRType).toUpperCase(); if (!TYPES[T]) throw new PSError(`Cannot validate argument on parameter 'RRType'. "${a.RRType}" isn't a record type.`, 'InvalidArgument', 'Use A, CNAME, PTR, SRV, NS or SOA.'); rs = rs.filter(r => r.type === T); }
        if (!rs.length && a.Name != null && a.Name !== '') throw new PSError(`Failed to get ${a.Name} record in ${z.name} zone on DC01 server.`, 'ObjectNotFound', `Get-DnsServerResourceRecord -ZoneName ${z.name} lists every record.`);
        return sortRecs(rs).map(r => recObj(z, r));
      } });
    async function addA(ctx, a, zn, name, ips) {
      const w = W(ctx), z = needZone(w, zn);
      if (name == null || name === '') throw new PSError('Say the record\'s name: -Name pos', 'InvalidArgument');
      const all = list(ips).map(str).filter(Boolean);
      if (!all.length) throw new PSError('Say the address: -IPv4Address 10.0.0.70', 'InvalidArgument');
      const out = [];
      for (const ip of all) {
        const r = addRecord(w, z.name, { name: str(name), type: 'A', data: ip, ttl: a.TimeToLive ? TTL(a.TimeToLive) : 3600, ptr: !!a.CreatePtr }, 'ps');
        if (r.error) throw new PSError(r.error, r.code || 'InvalidArgument', r.code === 'ResourceExists' ? `Get-DnsServerResourceRecord -ZoneName ${z.name} -Name ${str(name)} shows what's there.` : undefined);
        if (r.warn) ctx.out('WARNING: ' + r.warn, 'warn');
        if (a.PassThru) out.push(recObj(z, r.rec));
      }
      return out;
    }
    def('Add-DnsServerResourceRecordA', { params: { Name: P('string', 0), ZoneName: P('string', 1), IPv4Address: P('list', 2), CreatePtr: P('switch'), TimeToLive: P('any'), AllowUpdateAny: P('switch'), AgeRecord: P('switch'), PassThru: P('switch'), ComputerName: P('string') },
      syn: 'Add-DnsServerResourceRecordA -ZoneName <zone> -Name <name> -IPv4Address <ip> [-CreatePtr]',
      desc: 'Makes a Host (A) record: a name for an IPv4 address. -CreatePtr also makes the matching Pointer (PTR) record in the reverse zone, so the address leads back to the name.',
      ex: ['Add-DnsServerResourceRecordA -ZoneName mochi.local -Name pos -IPv4Address 10.0.0.70 -CreatePtr'],
      run: (ctx, a) => addA(ctx, a, a.ZoneName, a.Name, a.IPv4Address) });
    def('Add-DnsServerResourceRecordCName', { params: { Name: P('string', 0), HostNameAlias: P('string', 1), ZoneName: P('string', 2), TimeToLive: P('any'), PassThru: P('switch'), ComputerName: P('string') },
      syn: 'Add-DnsServerResourceRecordCName -ZoneName <zone> -Name <alias> -HostNameAlias <target FQDN>', desc: 'Makes an Alias (CNAME) record: one name that points at another name.',
      ex: ['Add-DnsServerResourceRecordCName -ZoneName mochi.local -Name print -HostNameAlias printer01.mochi.local'],
      run: (ctx, a) => {
        const w = W(ctx), z = needZone(w, a.ZoneName);
        const r = addRecord(w, z.name, { name: str(a.Name), type: 'CNAME', data: str(a.HostNameAlias), ttl: a.TimeToLive ? TTL(a.TimeToLive) : 3600 }, 'ps');
        if (r.error) throw new PSError(r.error, r.code || 'InvalidArgument');
        return a.PassThru ? [recObj(z, r.rec)] : [];
      } });
    def('Add-DnsServerResourceRecordPtr', { params: { Name: P('string', 0), ZoneName: P('string', 1), PtrDomainName: P('string', 2), TimeToLive: P('any'), PassThru: P('switch'), ComputerName: P('string') },
      syn: 'Add-DnsServerResourceRecordPtr -ZoneName 0.0.10.in-addr.arpa -Name <last number> -PtrDomainName <FQDN>', desc: 'Makes a Pointer (PTR) record in a reverse zone: an address that leads back to a name.',
      ex: ['Add-DnsServerResourceRecordPtr -ZoneName 0.0.10.in-addr.arpa -Name 70 -PtrDomainName pos.mochi.local'],
      run: (ctx, a) => {
        const w = W(ctx), z = needZone(w, a.ZoneName);
        if (!z.rev) throw new PSError(`${z.name} isn't a reverse lookup zone. PTR records go in 0.0.10.in-addr.arpa.`, 'InvalidArgument');
        const r = addRecord(w, z.name, { name: str(a.Name), type: 'PTR', data: str(a.PtrDomainName), ttl: a.TimeToLive ? TTL(a.TimeToLive) : 3600 }, 'ps');
        if (r.error) throw new PSError(r.error, r.code || 'InvalidArgument');
        return a.PassThru ? [recObj(z, r.rec)] : [];
      } });
    def('Add-DnsServerResourceRecord', { params: { ZoneName: P('string'), Name: P('string'), A: P('switch'), CName: P('switch'), Ptr: P('switch'), IPv4Address: P('list'), HostNameAlias: P('string'), PtrDomainName: P('string'), CreatePtr: P('switch'), TimeToLive: P('any'), PassThru: P('switch'), ComputerName: P('string') },
      syn: 'Add-DnsServerResourceRecord -ZoneName <zone> -A -Name <name> -IPv4Address <ip>\nAdd-DnsServerResourceRecord -ZoneName <zone> -CName -Name <alias> -HostNameAlias <FQDN>', desc: 'Makes a record of any type. Add-DnsServerResourceRecordA and friends do the same with fewer switches.',
      ex: ['Add-DnsServerResourceRecord -ZoneName mochi.local -A -Name pos -IPv4Address 10.0.0.70 -CreatePtr'],
      run: (ctx, a) => {
        if (a.A) return addA(ctx, a, a.ZoneName, a.Name, a.IPv4Address);
        if (a.CName) return CMD('add-dnsserverresourcerecordcname').run(ctx, a);
        if (a.Ptr) return CMD('add-dnsserverresourcerecordptr').run(ctx, a);
        throw new PSError('Say what kind of record: -A, -CName or -Ptr.', 'InvalidArgument');
      } });
    const CMD = k => PSX.CMDS[k];
    def('Remove-DnsServerResourceRecord', { params: { ZoneName: P('string', 0), RRType: P('string', 1), Name: P('string', 2), RecordData: P('list', 3), InputObject: P('any'), Force: P('switch'), PassThru: P('switch'), ComputerName: P('string') }, pipe: 'InputObject',
      syn: 'Remove-DnsServerResourceRecord -ZoneName <zone> -RRType <A|CNAME|Ptr> -Name <name> [-RecordData <data>] [-Force]\nGet-DnsServerResourceRecord -ZoneName <zone> -Name <name> | Remove-DnsServerResourceRecord -ZoneName <zone> -Force',
      desc: 'Deletes records. Without -RecordData it deletes every record of that type with that name. -Force skips the "are you sure?" question.',
      ex: ['Remove-DnsServerResourceRecord -ZoneName mochi.local -RRType A -Name pso -Force', 'Remove-DnsServerResourceRecord -ZoneName 0.0.10.in-addr.arpa -RRType Ptr -Name 70 -RecordData pso.mochi.local. -Force'],
      run: async (ctx, a) => {
        const w = W(ctx);
        let zn = a.ZoneName, name = a.Name, type = a.RRType, data = a.RecordData;
        if (isObj(a.InputObject) && a.InputObject.__rec) { const [z0, n0, t0, d0] = a.InputObject.__rec; zn = zn || z0; name = n0; type = t0; data = [d0]; }
        const z = needZone(w, zn);
        if (name == null || name === '') throw new PSError('Say which record: -Name pso', 'InvalidArgument', `Remove-DnsServerResourceRecord -ZoneName ${z.name} -RRType A -Name pso -Force`);
        if (!type) throw new PSError('Say which kind of record: -RRType A (or CNAME, Ptr...)', 'InvalidArgument');
        const T = String(type).toUpperCase(), n = cleanName(z, str(name));
        if (!TYPES[T]) throw new PSError(`"${type}" isn't a record type.`, 'InvalidArgument', 'Use A, CNAME, Ptr, SRV or NS.');
        const ds = data == null ? null : list(data).map(str);
        const hit = z.recs.filter(r => lc(r.name) === lc(n) && r.type === T && (!ds || ds.some(x => lc(isIp(x) ? numIp(ipNum(x)) : dotted(x)) === lc(r.data) || lc(x) === lc(rdata(r)))));
        if (!hit.length) throw new PSError(`Failed to get ${n} record in ${z.name} zone on DC01 server.`, 'ObjectNotFound', `Get-DnsServerResourceRecord -ZoneName ${z.name} -Name ${n} shows what's there.`);
        if (T === 'SOA') throw new PSError('The SOA record can\'t be deleted. Every zone needs one.', 'InvalidOperation');
        if (!a.Force && !(await ctx.confirm(a, 'Remove', `Removing DNS resource record set by name ${n} of type ${T} from zone ${z.name} on DC01 server. Do you want to continue?`))) return [];
        const out = hit.map(r => recObj(z, r));
        hit.forEach(r => removeRec(w, z.name, r, 'ps'));
        return a.PassThru ? out : [];
      } });

    // ---------- server settings ----------
    def('Get-DnsServerForwarder', { params: { ComputerName: P('string') }, syn: 'Get-DnsServerForwarder', desc: 'Shows the DNS servers DC01 asks about names that aren\'t ours (everything on the internet).', ex: ['Get-DnsServerForwarder'],
      run: ctx => { const w = W(ctx); readServer(w, 'ps'); const v = { UseRootHint: true, Timeout: 3, EnableReordering: true, IPAddress: w.dns.fwd.slice(), ReorderedIPAddress: w.dns.fwd.slice() }; hide(v, '__type', 'DnsServerForwarder'); return [v]; } });
    const fwdCmd = (name, desc, fn) => def(name, { params: { IPAddress: P('list', 0), Force: P('switch'), PassThru: P('switch'), ComputerName: P('string') }, syn: `${name} [-IPAddress] <ip>[,<ip>]`, desc, ex: [`${name} -IPAddress 9.9.9.9`],
      run: async (ctx, a) => {
        const w = W(ctx), ips = list(a.IPAddress).map(str).filter(Boolean);
        if (!ips.length && name !== 'Set-DnsServerForwarder') throw new PSError('Say which address: -IPAddress 9.9.9.9', 'InvalidArgument');
        const bad = ips.find(x => !isIp(x)); if (bad) throw new PSError(`"${bad}" isn't a valid IP address.`, 'InvalidArgument');
        if (name === 'Remove-DnsServerForwarder' && !a.Force && !(await ctx.confirm(a, 'Remove', `Removing forwarders ${ips.join(', ')} from DC01. Do you want to continue?`))) return [];
        setForwarders(w, fn(w.dns.fwd, ips), 'ps');
        return a.PassThru ? CMD('get-dnsserverforwarder').run(ctx, {}) : [];
      } });
    fwdCmd('Set-DnsServerForwarder', 'Replaces DC01\'s forwarders with this list.', (old, ips) => ips);
    fwdCmd('Add-DnsServerForwarder', 'Adds a forwarder to the end of the list.', (old, ips) => old.concat(ips));
    fwdCmd('Remove-DnsServerForwarder', 'Removes forwarders from the list.', (old, ips) => old.filter(x => !ips.includes(x)));
    def('Get-DnsServerGlobalQueryBlockList', { params: { ComputerName: P('string') }, syn: 'Get-DnsServerGlobalQueryBlockList',
      desc: 'Shows the global query block list: names DC01 refuses to answer, in every zone it hosts. wpad and isatap are on it by default, because anyone who can make those names can take over other computers\' web or network traffic.',
      ex: ['Get-DnsServerGlobalQueryBlockList'],
      run: ctx => { const w = W(ctx); readServer(w, 'ps'); const v = { Enable: w.dns.gqbl.enable, List: w.dns.gqbl.list.slice() }; hide(v, '__type', 'DnsServerGlobalQueryBlockList'); hide(v, '__ad', true); return [v]; } });
    def('Set-DnsServerGlobalQueryBlockList', { params: { List: P('list', 0), Enable: P('bool'), PassThru: P('switch'), ComputerName: P('string') },
      syn: 'Set-DnsServerGlobalQueryBlockList [-List <name>,<name>] [-Enable $true]', desc: 'Sets which names DC01 refuses to answer. The list replaces the old one, so include every name you want blocked. DNS Manager has no button for this: PowerShell (or dnscmd) is the way.',
      ex: ['Set-DnsServerGlobalQueryBlockList -List wpad,isatap', 'Set-DnsServerGlobalQueryBlockList -Enable $true'],
      run: (ctx, a) => {
        const w = W(ctx);
        if (a.List === undefined && a.Enable === undefined) throw new PSError('Say what to set: -List wpad,isatap or -Enable $true', 'InvalidArgument');
        setGqbl(w, { list: a.List === undefined ? null : list(a.List).map(str), enable: a.Enable === undefined ? null : a.Enable }, 'ps');
        return a.PassThru ? CMD('get-dnsserverglobalqueryblocklist').run(ctx, {}) : [];
      } });
    def('Clear-DnsServerCache', { params: { Force: P('switch'), ComputerName: P('string') }, syn: 'Clear-DnsServerCache [-Force]', desc: 'Empties the DNS server\'s cache of answers it got from other servers.', ex: ['Clear-DnsServerCache -Force'], run: () => [] });
    def('Clear-DnsClientCache', { syn: 'Clear-DnsClientCache', desc: 'Empties this computer\'s own list of recent DNS answers (same as ipconfig /flushdns).', ex: ['Clear-DnsClientCache'], run: () => [] });

    // ---------- lookups ----------
    function answerObj(r, a) {
      const sec = 'Answer';
      let v;
      if (a.type === 'A') { v = { Name: a.name, Type: 'A', TTL: a.ttl, Section: sec, IPAddress: a.data }; hide(v, '__table', ['Name', 'Type', 'TTL', 'Section', 'IPAddress']); }
      else if (a.type === 'SRV') { const m = a.data.match(/^\[(\d+)\]\[(\d+)\]\[(\d+)\]\[(.+?)\.?\]$/) || []; v = { Name: a.name, Type: 'SRV', TTL: a.ttl, Section: sec, NameTarget: m[4], Priority: +m[1], Weight: +m[2], Port: +m[3] }; hide(v, '__table', ['Name', 'Type', 'TTL', 'Section', 'NameTarget', 'Priority', 'Weight', 'Port']); }
      else { v = { Name: a.name, Type: a.type, TTL: a.ttl, Section: sec, NameHost: a.data }; hide(v, '__table', ['Name', 'Type', 'TTL', 'Section', 'NameHost']); }
      hide(v, '__type', 'DnsRecord'); return v;
    }
    const lookupError = r => {
      if (r.error === 'SERVFAIL') return new PSError(`${r.name} : This operation returned because the timeout period expired`, 'OperationTimeout', 'DC01 has no forwarders, so it can\'t ask anyone about internet names. Get-DnsServerForwarder');
      const hint = r.blocked ? `${r.name.split('.')[0]} is on DC01's global query block list, so DC01 answers "does not exist" on purpose. Get-DnsServerGlobalQueryBlockList`
        : r.auth && r.error === 'NXDOMAIN' ? `${r.zone} has no record called ${relName(r.name, r.zone)}. Get-DnsServerResourceRecord -ZoneName ${r.zone} lists them all.`
          : r.error === 'NODATA' ? 'That name exists, but not with that record type. Try -Type ANY.' : undefined;
      return new PSError(`${r.name} : ${r.error === 'NODATA' ? 'No records of the requested type' : 'DNS name does not exist'}`, 'ResourceUnavailable', hint);
    };
    def('Resolve-DnsName', { params: { Name: P('string', 0), Type: P('string', 1), DnsOnly: P('switch'), NoHostsFile: P('switch'), CacheOnly: P('switch') },
      syn: 'Resolve-DnsName [-Name] <name or IP> [[-Type] A|PTR|CNAME|SRV|NS|ANY] [-Server <dns server>]',
      desc: 'Asks DNS about a name, just like any computer would. Give it an IP address and it does a reverse lookup (PTR).',
      ex: ['Resolve-DnsName pos.mochi.local', 'Resolve-DnsName 10.0.0.70', 'Resolve-DnsName _ldap._tcp.mochi.local -Type SRV'],
      run: async (ctx, a) => {
        const w = W(ctx);
        if (a.Name == null || a.Name === '') a.Name = await ctx.askParam('Resolve-DnsName', 'Name');
        if (a.Server && !['10.0.0.10', 'dc01', 'dc01.mochi.local', '127.0.0.1', 'localhost'].includes(lc(a.Server))) throw new PSError(`${a.Name} : This operation returned because the timeout period expired`, 'OperationTimeout', 'Only DC01 (10.0.0.10) is a DNS server on our network.');
        const r = resolve(w, a.Name, a.Type, 'ps');
        if (r.error) throw lookupError(r);
        return r.answers.map(x => answerObj(r, x));
      } });
    def('nslookup', { raw: true, syn: 'nslookup <name or IP> [server]', desc: 'The classic DNS lookup tool. Resolve-DnsName is the PowerShell way.', ex: ['nslookup pos.mochi.local', 'nslookup 10.0.0.70'],
      run: (ctx, args) => {
        const w = W(ctx), t = []; for (let i = 0; i < args.length; i++) { if (args[i].t === 'param' && args[i + 1] && args[i + 1].t === 'assign') { t.push('-' + args[i].name + '=' + tok(args[i + 2])); i += 2; } else t.push(tok(args[i])); }
        let type = ''; const rest = [];
        for (const x of t) { const m = x.match(/^-(?:q|type|querytype)=(\w+)$/i); if (m) type = m[1].toUpperCase(); else if (!/^-/.test(x)) rest.push(x); }
        const head = ['Server:  dc01.mochi.local', 'Address:  10.0.0.10', ''];
        if (!rest.length) return [{ __fmt: true, lines: ['Default Server:  dc01.mochi.local', 'Address:  10.0.0.10', '', '(Interactive mode isn\'t available here. Type nslookup <name>, like nslookup pos.mochi.local)'] }];
        const q = rest[0], r = resolve(w, q, type === 'ANY' ? 'ANY' : type, 'ps');
        if (r.error) return [{ __fmt: true, lines: head.concat([`*** dc01.mochi.local can't find ${q}: ${r.error === 'NODATA' ? 'No records' : r.error === 'SERVFAIL' ? 'Server failed' : 'Non-existent domain'}`]) }];
        const lines = head.slice();
        if (!r.auth) lines.push('Non-authoritative answer:');
        const ptr = r.answers.find(x => x.type === 'PTR');
        if (ptr && isIp(q)) { r.answers.filter(x => x.type === 'PTR').forEach(x => lines.push(`Name:    ${x.data}`, `Address:  ${numIp(ipNum(q))}`, '')); return [{ __fmt: true, lines }]; }
        const as = r.answers.filter(x => x.type === 'A'), cn = r.answers.filter(x => x.type === 'CNAME');
        if (as.length) { lines.push(`Name:    ${as[0].name}`, as.length > 1 ? `Addresses:  ${as.map(x => x.data).join('\n          ')}` : `Address:  ${as[0].data}`); if (cn.length) lines.push(`Aliases:  ${cn.map(x => x.name).join('\n          ')}`); }
        else r.answers.forEach(x => lines.push(`${x.name}\t${x.type === 'SRV' ? 'SRV service location:\n\t  ' + x.data : x.type === 'NS' ? 'nameserver = ' + x.data : x.type + ' = ' + x.data}`));
        lines.push('');
        return [{ __fmt: true, lines }];
      } });
    const IPC = ['', 'Windows IP Configuration', ''];
    def('ipconfig', { raw: true, syn: 'ipconfig [/all] [/flushdns] [/registerdns]', desc: 'Shows network settings. /all shows everything, /flushdns empties the DNS cache.', ex: ['ipconfig', 'ipconfig /all', 'ipconfig /flushdns'],
      run: (ctx, args) => {
        const f = args.map(tok).map(lc);
        const base = ['', 'Ethernet adapter Ethernet:', '', '   Connection-specific DNS Suffix  . : mochi.local'];
        if (f.includes('/flushdns')) return [{ __fmt: true, lines: IPC.concat(['Successfully flushed the DNS Resolver Cache.', '']) }];
        if (f.includes('/registerdns')) return [{ __fmt: true, lines: IPC.concat(['Registration of the DNS resource records for all adapters of this computer has been initiated. Any errors will be reported in the Event Viewer in 15 minutes.', '']) }];
        if (f.some(x => /^\/(release|renew)$/.test(x))) return [{ __fmt: true, lines: IPC.concat(['The operation failed as no adapter is in the state permissible for this operation.', '', '(DC01 has a fixed address, not one from DHCP. Servers like DC01 keep the same address forever.)', '']) }];
        if (f.includes('/displaydns')) return [{ __fmt: true, lines: IPC.concat(['    dc01.mochi.local', '    ----------------------------------------', '    Record Name . . . . . : dc01.mochi.local', '    Record Type . . . . . : 1', '    Time To Live  . . . . : 3412', '    Data Length . . . . . : 4', '    Section . . . . . . . : Answer', '    A (Host) Record . . . : 10.0.0.10', '']) }];
        if (f.includes('/all')) return [{ __fmt: true, lines: IPC.concat(['', '   Host Name . . . . . . . . . . . . : DC01', '   Primary Dns Suffix  . . . . . . . : mochi.local', '   Node Type . . . . . . . . . . . . : Hybrid', '   IP Routing Enabled. . . . . . . . : No', '   WINS Proxy Enabled. . . . . . . . : No', '   DNS Suffix Search List. . . . . . : mochi.local'],
          base, ['   Description . . . . . . . . . . . : Microsoft Hyper-V Network Adapter', '   Physical Address. . . . . . . . . : 00-15-5D-0A-00-10', '   DHCP Enabled. . . . . . . . . . . : No', '   Autoconfiguration Enabled . . . . : Yes',
            '   IPv4 Address. . . . . . . . . . . : 10.0.0.10(Preferred)', '   Subnet Mask . . . . . . . . . . . : 255.255.255.0', '   Default Gateway . . . . . . . . . : 10.0.0.1', '   DNS Servers . . . . . . . . . . . : 10.0.0.10', '                                       127.0.0.1', '   NetBIOS over Tcpip. . . . . . . . : Enabled', '']) }];
        return [{ __fmt: true, lines: IPC.concat([''], base, ['   IPv4 Address. . . . . . . . . . . : 10.0.0.10', '   Subnet Mask . . . . . . . . . . . : 255.255.255.0', '   Default Gateway . . . . . . . . . : 10.0.0.1', '']) }];
      } });
    def('New-TimeSpan', { params: { Days: P('int'), Hours: P('int'), Minutes: P('int'), Seconds: P('int'), Start: P('any'), End: P('any') }, syn: 'New-TimeSpan [-Days <n>] [-Hours <n>] [-Minutes <n>] [-Seconds <n>]', desc: 'Makes a time span, like one day. DHCP lease durations are time spans.',
      ex: ['New-TimeSpan -Days 1', 'Set-DhcpServerv4Scope -ScopeId 10.0.0.0 -LeaseDuration (New-TimeSpan -Days 1)'],
      run: (ctx, a) => {
        let ms = ((a.Days || 0) * 86400 + (a.Hours || 0) * 3600 + (a.Minutes || 0) * 60 + (a.Seconds || 0)) * 1000;
        if (a.Start != null || a.End != null) ms = new Date(a.End || Date.now()).getTime() - new Date(a.Start || Date.now()).getTime();
        const s = Math.trunc(ms / 1000);
        const v = { Days: Math.trunc(s / 86400), Hours: Math.trunc(s % 86400 / 3600), Minutes: Math.trunc(s % 3600 / 60), Seconds: s % 60, Milliseconds: 0, Ticks: ms * 10000, TotalDays: ms / DAY, TotalHours: ms / HOUR, TotalMinutes: ms / MIN, TotalSeconds: ms / 1000, TotalMilliseconds: ms };
        hide(v, '__ms', ms); hide(v, '__type', 'TimeSpan'); hide(v, 'toString', () => fmtSpan(ms));
        return [v];
      } });

    // ---------- DHCP ----------
    const needScope = (w, id) => {
      const s = scope(w, id == null || id === '' ? SCOPE : str(id));
      if (!s) throw new PSError(`Failed to get scope ${str(id)} on DHCP server DC01. The specified DHCP scope does not exist.`, 'ObjectNotFound', 'Get-DhcpServerv4Scope lists the scopes. Ours is 10.0.0.0.');
      return s;
    };
    function scopeObj(s) {
      const v = { ScopeId: s.id, SubnetMask: s.mask, Name: s.name, State: s.state, StartRange: s.start, EndRange: s.end, LeaseDuration: fmtSpan(s.lease), Description: s.desc, Type: 'Dhcp' };
      hide(v, '__scope', s.id); hide(v, '__type', 'DhcpServerv4Scope'); hide(v, '__table', ['ScopeId', 'SubnetMask', 'Name', 'State', 'StartRange', 'EndRange', 'LeaseDuration']);
      return v;
    }
    function leaseObj(s, L) {
      const v = { IPAddress: L.ip, ScopeId: s.id, ClientId: L.mac, HostName: L.host, AddressState: L.res ? 'ActiveReservation' : 'Active', LeaseExpiryTime: L.exp ? new Date(L.exp) : null, ClientType: 'Dhcp', Description: '' };
      hide(v, '__lease', L.ip); hide(v, '__type', 'DhcpServerv4Lease'); hide(v, '__table', ['IPAddress', 'ScopeId', 'ClientId', 'HostName', 'AddressState', 'LeaseExpiryTime']);
      return v;
    }
    def('Get-DhcpServerv4Scope', { params: { ScopeId: P('string', 0), ComputerName: P('string') }, syn: 'Get-DhcpServerv4Scope [[-ScopeId] 10.0.0.0]', desc: 'Shows DC01\'s DHCP scopes: the range of addresses it hands out, and for how long (the lease duration).',
      ex: ['Get-DhcpServerv4Scope', 'Get-DhcpServerv4Scope -ScopeId 10.0.0.0 | Format-List *'],
      run: (ctx, a) => { const w = W(ctx); readScope(w, 'ps'); return a.ScopeId ? [scopeObj(needScope(w, a.ScopeId))] : w.dhcp.scopes.map(scopeObj); } });
    def('Set-DhcpServerv4Scope', { params: { ScopeId: P('string', 0), Name: P('string'), Description: P('string'), StartRange: P('string'), EndRange: P('string'), LeaseDuration: P('any'), State: P('string'), PassThru: P('switch'), ComputerName: P('string') },
      syn: 'Set-DhcpServerv4Scope [-ScopeId] 10.0.0.0 [-LeaseDuration 1.00:00:00] [-StartRange <ip>] [-EndRange <ip>] [-State Active|InActive]',
      desc: 'Changes a scope: how long leases last (days.hours:minutes:seconds), the address range, or switches it on and off.',
      ex: ['Set-DhcpServerv4Scope -ScopeId 10.0.0.0 -LeaseDuration 1.00:00:00', 'Set-DhcpServerv4Scope -ScopeId 10.0.0.0 -EndRange 10.0.0.150'],
      run: (ctx, a) => {
        const w = W(ctx), s = needScope(w, a.ScopeId);
        const spec = { start: a.StartRange, end: a.EndRange, name: a.Name, desc: a.Description, state: a.State };
        if (a.LeaseDuration !== undefined) {
          if (typeof a.LeaseDuration === 'number') throw new PSError(`Cannot convert value "${a.LeaseDuration}" to a lease duration.`, 'InvalidArgument', 'Lease durations are time spans: 1.00:00:00 is one day, 08:00:00 is eight hours.');
          const ms = parseSpan(a.LeaseDuration);
          if (ms == null) throw new PSError(`Cannot convert value "${str(a.LeaseDuration)}" to type "System.TimeSpan".`, 'InvalidArgument', 'Use days.hours:minutes:seconds, like 1.00:00:00 for one day.');
          if (ms === 0) throw new PSError('The lease duration can\'t be zero.', 'InvalidArgument');
          spec.lease = ms;
        }
        const r = setScope(w, s.id, spec, 'ps');
        if (r.error) throw new PSError(r.error, 'InvalidArgument');
        return a.PassThru ? [scopeObj(s)] : [];
      } });
    def('Get-DhcpServerv4Lease', { params: { ScopeId: P('string', 0), IPAddress: P('list'), ClientId: P('list'), AllLeases: P('switch'), BadLeases: P('switch'), ComputerName: P('string') },
      syn: 'Get-DhcpServerv4Lease [-ScopeId] 10.0.0.0 [-IPAddress <ip>]', desc: 'Lists the addresses DHCP has handed out (leases): which device has which address, and until when.',
      ex: ['Get-DhcpServerv4Lease -ScopeId 10.0.0.0', 'Get-DhcpServerv4Lease -IPAddress 10.0.0.88', "Get-DhcpServerv4Lease -ScopeId 10.0.0.0 | Where-Object HostName -like 'POPUP*'"],
      run: (ctx, a) => {
        const w = W(ctx); readScope(w, 'ps');
        if (a.BadLeases) return [];
        const s = needScope(w, a.ScopeId);
        let ls = leasesOf(w, s);
        if (a.IPAddress !== undefined) {
          const want = list(a.IPAddress).map(str);
          ls = ls.filter(L => want.includes(L.ip));
          if (!ls.length) throw new PSError(`Failed to get lease information for IP address ${want.join(', ')} on DHCP server DC01. The specified IPv4 address is not being used as a lease.`, 'ObjectNotFound');
        }
        if (a.ClientId !== undefined) { const want = list(a.ClientId).map(x => lc(str(x)).replace(/[:]/g, '-')); ls = ls.filter(L => want.includes(lc(L.mac))); }
        return ls.map(L => leaseObj(s, L));
      } });
    def('Remove-DhcpServerv4Lease', { params: { ScopeId: P('list', 0), IPAddress: P('list'), ClientId: P('list'), InputObject: P('any'), BadLeases: P('switch'), PassThru: P('switch'), ComputerName: P('string') }, pipe: 'InputObject',
      syn: 'Remove-DhcpServerv4Lease -IPAddress <ip>[,<ip>]\nGet-DhcpServerv4Lease -ScopeId 10.0.0.0 | Where-Object ... | Remove-DhcpServerv4Lease\nRemove-DhcpServerv4Lease -ScopeId 10.0.0.0   (careful: deletes EVERY lease in the scope)',
      desc: 'Deletes leases so their addresses go back in the pool. A device that is still here just asks again, so only delete leases of devices that are really gone.',
      ex: ['Remove-DhcpServerv4Lease -IPAddress 10.0.0.93', "Get-DhcpServerv4Lease -ScopeId 10.0.0.0 | Where-Object HostName -like 'POPUP-READER*' | Remove-DhcpServerv4Lease"],
      run: (ctx, a) => {
        const w = W(ctx), out = [], s = needScope(w, isObj(a.InputObject) ? a.InputObject.ScopeId : SCOPE);
        let ips;
        if (a.InputObject !== undefined) ips = list(a.InputObject).map(x => isObj(x) ? (x.__lease || x.IPAddress) : str(x));
        else if (a.IPAddress !== undefined) ips = list(a.IPAddress).map(str);
        else if (a.ClientId !== undefined) { const want = list(a.ClientId).map(x => lc(str(x)).replace(/:/g, '-')); ips = w.dhcp.leases.filter(L => want.includes(lc(L.mac))).map(L => L.ip); }
        else if (a.ScopeId !== undefined) { if (a.BadLeases) return []; needScope(w, list(a.ScopeId)[0]); ips = leasesOf(w, s).map(L => L.ip); }
        else throw new PSError('Say which lease: -IPAddress 10.0.0.93, or pipe leases in from Get-DhcpServerv4Lease.', 'InvalidArgument');
        for (const ip of ips) {
          const L = w.dhcp.leases.find(x => x.ip === ip);
          if (!L) { ctx.printError(new PSError(`Failed to delete lease ${ip} from scope ${s.id} on DHCP server DC01. The specified IPv4 address is not being used as a lease.`, 'ObjectNotFound'), 'Remove-DhcpServerv4Lease'); continue; }
          if (a.PassThru) out.push(leaseObj(s, L));
          removeLease(w, ip, 'ps');
        }
        return out;
      } });
    def('Get-DhcpServerv4ScopeStatistics', { params: { ScopeId: P('string', 0), ComputerName: P('string') }, syn: 'Get-DhcpServerv4ScopeStatistics [[-ScopeId] 10.0.0.0]', desc: 'How full the scope is: addresses free, in use, and the percentage in use.',
      ex: ['Get-DhcpServerv4ScopeStatistics'],
      run: (ctx, a) => { const w = W(ctx); readScope(w, 'ps'); const s = needScope(w, a.ScopeId), st = stats(w, s);
        const v = { ScopeId: s.id, Free: st.free, InUse: st.inUse, PercentageInUse: st.pct, Reserved: st.reserved, Pending: 0, SuperscopeName: '' };
        hide(v, '__table', Object.keys(v)); hide(v, '__type', 'DhcpServerv4ScopeStatistics'); return [v]; } });
    const exObj = (s, e) => { const v = { ScopeId: s.id, StartRange: e[0], EndRange: e[1] }; hide(v, '__type', 'DhcpServerv4ExclusionRange'); return v; };
    def('Get-DhcpServerv4ExclusionRange', { params: { ScopeId: P('string', 0), ComputerName: P('string') }, syn: 'Get-DhcpServerv4ExclusionRange [[-ScopeId] 10.0.0.0]', desc: 'Addresses inside the range that DHCP must never hand out, because something has them as a fixed address.',
      ex: ['Get-DhcpServerv4ExclusionRange -ScopeId 10.0.0.0'],
      run: (ctx, a) => { const w = W(ctx); readScope(w, 'ps'); const s = needScope(w, a.ScopeId); return s.excl.map(e => exObj(s, e)); } });
    def('Add-DhcpServerv4ExclusionRange', { params: { ScopeId: P('string', 0), StartRange: P('string', 1), EndRange: P('string', 2), ComputerName: P('string') }, syn: 'Add-DhcpServerv4ExclusionRange -ScopeId 10.0.0.0 -StartRange <ip> -EndRange <ip>', desc: 'Stops DHCP handing out a range of addresses.',
      ex: ['Add-DhcpServerv4ExclusionRange -ScopeId 10.0.0.0 -StartRange 10.0.0.70 -EndRange 10.0.0.70'],
      run: (ctx, a) => { const w = W(ctx), s = needScope(w, a.ScopeId); const r = addExcl(w, s.id, a.StartRange, a.EndRange || a.StartRange, 'ps'); if (r.error) throw new PSError(r.error, 'InvalidArgument'); return []; } });
    def('Remove-DhcpServerv4ExclusionRange', { params: { ScopeId: P('string', 0), StartRange: P('string', 1), EndRange: P('string', 2), ComputerName: P('string') }, syn: 'Remove-DhcpServerv4ExclusionRange -ScopeId 10.0.0.0 -StartRange <ip> -EndRange <ip>', desc: 'Lets DHCP hand out an excluded range again. Only do this if nothing has those addresses as fixed addresses!',
      ex: ['Remove-DhcpServerv4ExclusionRange -ScopeId 10.0.0.0 -StartRange 10.0.0.20 -EndRange 10.0.0.79'],
      run: (ctx, a) => { const w = W(ctx), s = needScope(w, a.ScopeId); if (!removeExcl(w, s.id, str(a.StartRange), str(a.EndRange || a.StartRange), 'ps')) throw new PSError(`Failed to delete exclusion range ${a.StartRange} - ${a.EndRange} from scope ${s.id}. The exclusion range does not exist.`, 'ObjectNotFound', 'Get-DhcpServerv4ExclusionRange shows them.'); return []; } });
    def('Get-DhcpServerv4Reservation', { params: { ScopeId: P('string', 0), IPAddress: P('list'), ComputerName: P('string') }, syn: 'Get-DhcpServerv4Reservation [-ScopeId] 10.0.0.0', desc: 'Reservations: devices that always get the same address from DHCP (matched by their MAC address).',
      ex: ['Get-DhcpServerv4Reservation -ScopeId 10.0.0.0'],
      run: (ctx, a) => { const w = W(ctx); readScope(w, 'ps'); const s = needScope(w, a.ScopeId);
        return w.dhcp.res.map(r => { const v = { IPAddress: r.ip, ScopeId: s.id, ClientId: r.mac, Name: r.name, Type: 'Both', Description: r.desc }; hide(v, '__table', ['IPAddress', 'ScopeId', 'ClientId', 'Name', 'Type', 'Description']); hide(v, '__type', 'DhcpServerv4Reservation'); return v; }); } });
    def('Get-DhcpServerv4OptionValue', { params: { ScopeId: P('string', 0), OptionId: P('list'), ComputerName: P('string') }, syn: 'Get-DhcpServerv4OptionValue [-ScopeId] 10.0.0.0', desc: 'The extra settings DHCP gives out with every address: the router (003), DNS servers (006) and DNS domain name (015).',
      ex: ['Get-DhcpServerv4OptionValue -ScopeId 10.0.0.0'],
      run: (ctx, a) => { const w = W(ctx); readScope(w, 'ps'); needScope(w, a.ScopeId);
        return w.dhcp.opts.map(([id, n, val]) => { const v = { OptionId: id, Name: n, Type: id === 15 ? 'String' : 'IPv4Address', Value: [val], VendorClass: '', UserClass: '', PolicyName: '' }; hide(v, '__table', ['OptionId', 'Name', 'Type', 'Value', 'VendorClass', 'UserClass', 'PolicyName']); return v; }); } });

    const HI = PSX.HELP_INDEX;
    let at = HI.findIndex(x => /^  Printing/.test(x)); if (at < 0) at = HI.findIndex(x => /^  Files/.test(x));
    if (at >= 0 && !HI.some(x => /^  DNS  /.test(x))) HI.splice(at + 1, 0,
      '  DNS               Resolve-DnsName  Get-DnsServerZone  Get-DnsServerResourceRecord  Add-DnsServerResourceRecordA',
      '                    Remove-DnsServerResourceRecord  Remove-DnsServerZone  Get-DnsServerForwarder',
      '                    Get-DnsServerGlobalQueryBlockList  Set-DnsServerGlobalQueryBlockList  nslookup  ipconfig',
      '  DHCP              Get-DhcpServerv4Scope  Set-DhcpServerv4Scope  Get-DhcpServerv4Lease  Remove-DhcpServerv4Lease',
      '                    Get-DhcpServerv4ScopeStatistics  Get-DhcpServerv4ExclusionRange  Get-DhcpServerv4Reservation');
  }

  if (window.TOOLS && window.TOOLS.onEnsure) window.TOOLS.onEnsure(ensure);
  window.DNS = {
    Z, MSDCS, RZ, AUDIT, SCOPE, TYPES, DC_GUID, LEASES, STALE, FORWARD_ANSWER, ipNum, numIp, isIp, inLan, STATIC, STATIC_NAME, fmtSpan, fmtTtl, parseSpan, macFor,
    seed, ensure, zones, zone, zoneFor, relName, fqdn, revName, rdata, sortRecs, recsAt, readZone, readServer, addRecord, removeRec, removeRecords, setA,
    addCondFwd, removeZone, setGqbl, setForwarders, resolve, kaliA, kaliPTR, audit,
    scope, pool, leasesOf, stats, grant, readScope, removeLease, setScope, addExcl, removeExcl, clashes,
  };
})();
