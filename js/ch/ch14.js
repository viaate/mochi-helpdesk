// ch/ch14.js: Chapter 14 "Name that host" (Network Administrator): DNS and DHCP on DC01.
// t40: a typo in a new DNS record. t41: the DHCP pool is full of devices that left. t42: someone used a DnsAdmins account to tamper with DNS.
// Model: js/dns.js (window.DNS). Apps: DNS Manager (apps/dns.js) and DHCP (apps/dhcp.js).
(function () {
  'use strict';
  const TK = window.TICKETS; if (!TK || !TK.addChapter || !window.DNS) return;
  const H = TK.H, A = H.A, SEC = H.SEC, U = H.U, inGroup = H.inGroup, toolLog = H.toolLog;
  const D = () => window.DNS;
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const Z = 'mochi.local', RZ = '0.0.10.in-addr.arpa', SVC = 'svc-menuboard';

  // ---------------- helpers ----------------
  const at = (w, zn, n) => D().recsAt(w, zn, n);
  const aOf = (w, n) => at(w, Z, n).filter(r => r.type === 'A').map(r => r.data);
  const ptr70 = w => at(w, RZ, '70').filter(r => r.type === 'PTR').map(r => r.data.toLowerCase());
  const CORE = [['dc01 (Host A)', w => aOf(w, 'dc01').includes('10.0.0.10')], ['(same as parent folder) (Host A)', w => aOf(w, '@').includes('10.0.0.10')],
    ['_ldap._tcp (SRV)', w => at(w, Z, '_ldap._tcp').some(r => r.type === 'SRV')], ['_kerberos._tcp (SRV)', w => at(w, Z, '_kerberos._tcp').some(r => r.type === 'SRV')]];
  const coreMissing = w => !D().zone(w, Z) ? ['the whole mochi.local zone'] : CORE.filter(([, f]) => !f(w)).map(([n]) => n);
  const coreOk = w => !coreMissing(w).length;
  function dnsGroups(w) {
    if (!A.findGroup(w, 'DnsAdmins')) A.createGroup(w, { name: 'DnsAdmins', sam: 'DnsAdmins', parent: A.OU.users, scope: 'DomainLocal', category: 'Security', desc: 'DNS Administrators Group' }, 'story');
    if (!A.findGroup(w, 'DnsUpdateProxy')) A.createGroup(w, { name: 'DnsUpdateProxy', sam: 'DnsUpdateProxy', parent: A.OU.users, scope: 'Global', category: 'Security', desc: 'DNS clients who are permitted to perform dynamic updates on behalf of some other clients (such as DHCP servers).' }, 'story');
  }
  // The menu boards' service account. The vendor asked for DnsAdmins "so the boards can register their names".
  function menuAccount(w, join) {
    dnsGroups(w);
    let u = U(w, SVC);
    if (!u) {
      u = A.createUser(w, { sam: SVC, name: SVC, parent: A.OU.users, pwd: 'Bb#7qLm!x2Rw9-sync', enabled: true, desc: 'BoardBuddy menu board sync. Vendor asked for DnsAdmins.' }, 'story');
      u.created = Date.now() - 400 * DAY; u.pwdSet = u.created; u.modified = u.created;
    }
    const g = A.findGroup(w, 'DnsAdmins');
    if (join && !g.members.includes(u.id)) g.members.push(u.id);
    return u;
  }
  const TABS = ['DELIVERY-TAB-01', 'DELIVERY-TAB-02', 'DELIVERY-TAB-03'];
  const stale = w => w.dhcp.leases.filter(L => !L.live);
  const and = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  const fwdZone = w => D().zone(w, 'sugarsupply.example');

  // ---------------- t40: a typo in DNS ----------------
  const t40 = {
    id: 't40', ch: 14, num: 1040, npc: 'bun', title: 'pos.mochi.local can\'t be found',
    from: 'Bun Hopkins (bhopkins), Bakery',
    body: 'The kitchen screen says "Cannot find pos.mochi.local", so no orders reach the kitchen. Kiwi set up the new POS server last night: it\'s 10.0.0.70, and Kiwi said it\'s "in DNS".',
    need: ['In DNS Manager on DC01, look in the mochi.local zone. Why is there no pos?', 'Make a Host (A) record pos for 10.0.0.70, with its Pointer (PTR) record.', 'Delete the typo record, and its PTR record in 0.0.10.in-addr.arpa.', 'Look at both zones again to check.'],
    intro: ['Hi! The new till system arrived last night, and Kiwi set up its server before going home.', 'But the kitchen screen just says "Cannot find pos.mochi.local". No orders are coming through, so we\'re reading them off the till and shouting!', 'Kiwi said the server is 10.0.0.70 and that it\'s all "in DNS". Whatever that means. Can you look?'],
    waiting: ['Is the kitchen screen fixed yet? The tickets are piling up!'],
    thanks: ['ORDERS! They\'re popping up on the kitchen screen again!', 'One swapped letter. Pos, pso. I\'d have stared at that all day and never seen it.'],
    lesson: {
      title: 'Names for addresses: DNS records',
      why: ['DNS turns names into addresses. When the kitchen screen asks for pos.mochi.local, DC01 looks in its mochi.local zone for a Host (A) record called pos. No record means no address, so "Cannot find pos.mochi.local".',
        'Last night\'s record was typed pso instead of pos. Make a new Host (A) record with the right name, and delete the typo: two names for one server only cause confusion later.',
        'A Host (A) record usually has a twin in the reverse zone 0.0.10.in-addr.arpa: a Pointer (PTR) record that turns 10.0.0.70 back into a name. Logs and tools use it to show names instead of numbers, so it should say pos too.'],
      words: [['Zone', 'A part of DNS that one server is in charge of. mochi.local is ours.'], ['Host (A) record', 'A name and the IPv4 address it stands for.'], ['PTR record', 'The reverse: an address and the name it belongs to. PTR records live in reverse zones like 0.0.10.in-addr.arpa.'], ['FQDN', 'Fully qualified domain name: the whole name, like pos.mochi.local.']],
      guiLabel: 'DNS Manager', guiApp: 'dns',
      gui: ['Open DNS Manager on DC01. Expand DC01 > Forward Lookup Zones and click mochi.local. Find pso.', 'Right-click mochi.local > New Host (A or AAAA)... Name: pos. IP address: 10.0.0.70. Tick "Create associated pointer (PTR) record". Press Add Host.',
        'Right-click pso > Delete > Yes.', 'Open Reverse Lookup Zones > 0.0.10.in-addr.arpa. Right-click the 10.0.0.70 record that says pso.mochi.local > Delete > Yes.', 'Click mochi.local and 0.0.10.in-addr.arpa again to check: pos is there, pso is gone, and 10.0.0.70 says pos.mochi.local.'],
      ps: ['# Make the right record, and its PTR for reverse lookups', 'Add-DnsServerResourceRecordA -ZoneName mochi.local -Name pos -IPv4Address 10.0.0.70 -CreatePtr',
        '# Delete the typo, and the typo\'s PTR', 'Remove-DnsServerResourceRecord -ZoneName mochi.local -RRType A -Name pso -Force', 'Remove-DnsServerResourceRecord -ZoneName 0.0.10.in-addr.arpa -RRType Ptr -Name 70 -RecordData pso.mochi.local. -Force'],
      check: ['Resolve-DnsName pos.mochi.local', 'Resolve-DnsName 10.0.0.70'],
      note: 'The kitchen screen may remember the old "not found" answer for a few minutes. Waiting, or running ipconfig /flushdns on it, clears that.',
    },
    findings: [
      { q: 'Why couldn\'t the kitchen screen find the POS server?', opts: ['The record was typed pso, so pos.mochi.local didn\'t exist', 'The POS server was switched off', 'The kitchen screen had the wrong Wi-Fi password'], a: 0, why: 'mochi.local had pso, not pos. DNS only answers for names that are really there.' },
      { q: 'What does the Pointer (PTR) record 70 in 0.0.10.in-addr.arpa do?', opts: ['Turns 10.0.0.70 back into a name (a reverse lookup)', 'Points one name at another name', 'Lends 10.0.0.70 to a device for 8 days'], a: 0, why: 'Reverse zones answer "which name has this address?". Pointing a name at a name is an Alias (CNAME); lending addresses is DHCP.' },
    ],
    setup(w) {
      D().ensure(w); dnsGroups(w);
      const t = Date.now() - 14 * HOUR;
      D().addRecord(w, Z, { name: 'pso', type: 'A', data: '10.0.0.70', ttl: 3600, ptr: true }, 'story');
      D().audit(w, 515, { type: '1 (A)', name: 'pso.mochi.local', ttl: 3600, rdata: '10.0.0.70', zone: Z }, 'kbyteworth', t);
      D().audit(w, 515, { type: '12 (PTR)', name: '70.0.0.10.in-addr.arpa', ttl: 3600, rdata: 'pso.mochi.local.', zone: RZ }, 'kbyteworth', t + 1000);
    },
    after(w) {
      D().ensure(w); dnsGroups(w);
      D().removeRecords(w, Z, 'pso', 'A', null, 'story');
      D().removeRecords(w, RZ, '70', 'PTR', 'pso.mochi.local.', 'story');
      if (!aOf(w, 'pos').includes('10.0.0.70')) D().addRecord(w, Z, { name: 'pos', type: 'A', data: '10.0.0.70', ttl: 3600, ptr: true }, 'story');
    },
    checks: [
      { label: 'pos.mochi.local is a Host (A) record for 10.0.0.70', test: w => { const a = aOf(w, 'pos'); return a.length === 1 && a[0] === '10.0.0.70'; },
        fail: w => {
          const cn = at(w, Z, 'pos').find(r => r.type === 'CNAME');
          if (cn) return `pos is an alias (CNAME) for ${cn.data.replace(/\.$/, '')}. An alias to the typo breaks again the moment pso goes. Make pos a Host (A) record for 10.0.0.70.`;
          const a = aOf(w, 'pos');
          if (!a.length) return 'There\'s still no record called pos in mochi.local. Right-click mochi.local > New Host (A or AAAA)...: pos, 10.0.0.70.';
          return `pos.mochi.local points to ${and(a)}, but the new POS server is 10.0.0.70.`;
        } },
      { label: 'The typo record pso is gone', test: w => !at(w, Z, 'pso').length, fail: 'pso.mochi.local (the typo) is still in mochi.local. Delete it so nobody uses the wrong name later.' },
      { label: '10.0.0.70 points back to pos.mochi.local', test: w => { const p = ptr70(w); return p.length === 1 && p[0] === 'pos.mochi.local.'; },
        fail: w => {
          const p = ptr70(w);
          if (p.includes('pso.mochi.local.')) return '10.0.0.70 still points back to pso.mochi.local. In the reverse zone 0.0.10.in-addr.arpa, delete the Pointer (PTR) record 10.0.0.70 that says pso.mochi.local.';
          if (!p.length) return 'Nothing turns 10.0.0.70 back into a name. Make its PTR record: tick "Create associated pointer (PTR) record" when you make pos, or add a PTR record 70 in 0.0.10.in-addr.arpa.';
          return `10.0.0.70 points back to ${and(p.map(x => x.replace(/\.$/, '')))}. It should only say pos.mochi.local.`;
        } },
      { label: 'The domain controller\'s records are untouched', test: coreOk, fail: w => `${and(coreMissing(w))} ${coreMissing(w).length > 1 ? 'are' : 'is'} gone from mochi.local! Computers find DC01, and sign in, with those records.` },
    ],
    targets: ['dns:*'], verify: ['dns:zone:mochi.local', 'dns:zone:0.0.10.in-addr.arpa'],
    quickFn: w => { D().readZone(w, Z, 'check'); D().readZone(w, RZ, 'check'); const r = n => { const x = at(w, Z, n); return x.length ? x.map(y => `${y.type} ${y.data}`).join(', ') : '(no record)'; };
      return ['mochi.local:', `   pos   ${r('pos')}`, `   pso   ${r('pso')}`, '0.0.10.in-addr.arpa:', `   70    ${ptr70(w).join(', ') || '(no PTR record)'}`]; },
    chips: ['pos.mochi.local', '10.0.0.70', 'pso', '0.0.10.in-addr.arpa'],
  };

  // ---------------- t41: the address pool is full ----------------
  const t41 = {
    id: 't41', ch: 14, num: 1041, npc: 'noodle', title: 'New tablets get 169.254 addresses',
    from: 'Noodle Dashwood (ndashwood), Delivery',
    body: 'Our three new delivery tablets join the Wi-Fi but can\'t reach anything. Settings says their IP address is 169.254-something. My phone works fine on the same Wi-Fi!',
    need: ['Open DHCP on DC01. Look at the scope\'s Address Leases: why is there no address left?', 'Delete the leases of devices that are gone: the 10 card readers from the weekend pop-up market (POPUP-READER-01 to 10), Waffles\' old phone, and the oven technician\'s laptop.', 'Leave every other lease alone: those devices are still here.', 'Make leases last 1 day, so visitors\' addresses come back by themselves.', 'Check that the tablets got addresses.'],
    intro: ['Hiya! Look: shiny new delivery tablets. Three of them!', 'They join the Wi-Fi fine, but then nothing works. No maps, no orders. Settings says the IP address is 169.254.something.', 'My phone works on the same Wi-Fi though. Kiwi mumbled something about "the pool being full" and ran off. We don\'t even have a pool!'],
    waiting: ['Tablets still say 169.254. The deliveries are piling up by the door!'],
    thanks: ['They\'ve got real addresses! 10.0.0-something! The maps are loading!', 'So the card readers from the pop-up market were still holding addresses days after they went back to the rental shop? Sneaky little things.'],
    lesson: {
      title: 'DHCP: lending addresses, and getting them back',
      why: ['DHCP lends addresses to devices: each loan is a lease. Our scope lends 10.0.0.80 to 10.0.0.110 (only 31 addresses) for 8 days at a time. 10.0.0.20 to 10.0.0.79 is excluded, because PCs, servers and the printer have fixed addresses there.',
        'Devices that leave rarely give their address back. Ten card readers from the weekend pop-up market, the phone of someone who left, and a visitor\'s laptop still hold addresses, so the pool is full. A device that gets no address gives itself a 169.254.x.x one (APIPA), and that can\'t reach anything.',
        'Delete the leases of devices that are really gone, and only those. Then shorten the lease: with 1 day, a visitor\'s address comes back the next day by itself.'],
      words: [['Lease', 'An address lent to a device for a while. The device renews it about halfway through.'], ['Scope', 'The range of addresses DHCP lends on one network, plus settings like the router and DNS server.'], ['Exclusion', 'Addresses in the range that DHCP must never lend, because something uses them as a fixed address.'], ['APIPA', 'Automatic Private IP Addressing: the 169.254.x.x address a device gives itself when no DHCP server answers.']],
      guiLabel: 'DHCP', guiApp: 'dhcp',
      gui: ['Open DHCP on DC01. Expand dc01.mochi.local > IPv4 > Scope [10.0.0.0] Mochi Co LAN and click Address Leases.', 'Click the first POPUP-READER lease, then Ctrl+click the other nine, Waffles-iPhone and OVEN-TECH-LAPTOP. Press Delete, then Yes.',
        'Right-click the scope > Properties. Under "Lease duration for DHCP clients", set 1 day, 0 hours, 0 minutes. OK.', 'Click Address Leases again (or press F5): the three DELIVERY-TAB tablets should be there. Right-click the scope > Display Statistics shows how full it is.'],
      ps: ['# See every lease', 'Get-DhcpServerv4Lease -ScopeId 10.0.0.0', '# Delete the 10 pop-up card readers', "Get-DhcpServerv4Lease -ScopeId 10.0.0.0 | Where-Object HostName -like 'POPUP-READER*' | Remove-DhcpServerv4Lease",
        '# Waffles\' old phone and the oven technician\'s laptop', 'Remove-DhcpServerv4Lease -IPAddress 10.0.0.93,10.0.0.99', '# Lend addresses for 1 day', 'Set-DhcpServerv4Scope -ScopeId 10.0.0.0 -LeaseDuration 1.00:00:00'],
      check: ['Get-DhcpServerv4ScopeStatistics -ScopeId 10.0.0.0', "Get-DhcpServerv4Lease -ScopeId 10.0.0.0 | Where-Object HostName -like 'DELIVERY*'"],
      note: 'A new lease duration only applies when each device next renews, so leases already handed out keep their old end date. That\'s why the gone devices had to be deleted by hand. And never run Remove-DhcpServerv4Lease -ScopeId 10.0.0.0 on its own: that deletes every lease in the scope.',
    },
    findings: [
      { q: 'Why did the tablets get 169.254.x.x addresses?', opts: ['The pool was full, so no DHCP server offered them an address and they made up their own (APIPA)', 'Someone typed 169.254 addresses into them', 'The tablets are broken'], a: 0, why: '169.254.x.x means "I asked for an address and nobody answered". DHCP couldn\'t answer: every address was lent out.' },
      { q: 'Why were the pop-up card readers still holding addresses days later?', opts: ['A lease lasts 8 days, and a device that leaves doesn\'t give its address back', 'They were still switched on at the market', 'DHCP keeps every address forever'], a: 0, why: 'Nobody tells DHCP that a device left for good. Its lease just runs out at the end of the lease time.' },
    ],
    setup(w) {
      D().ensure(w);
      const d = w.dhcp, now = Date.now();
      for (const [o, host, ago] of D().STALE) if (!d.leases.some(L => L.ip === '10.0.0.' + o)) d.leases.push({ ip: '10.0.0.' + o, mac: D().macFor(host), host, exp: now - ago * HOUR + 8 * DAY, live: false, res: false });
      d.waiting = TABS.filter(h => !d.leases.some(L => L.host === h)).map(h => ({ host: h, mac: D().macFor(h) }));
      d.bumped = [];
      SEC.addEvent(w, 'System', 1020, now - 50 * HOUR, { scope: '10.0.0.0', pct: 93, left: 2 });
      SEC.addEvent(w, 'System', 1020, now - 49 * HOUR, { scope: '10.0.0.0', pct: 100, left: 0 });
      SEC.addEvent(w, 'System', 1020, now - 25 * MIN, { scope: '10.0.0.0', pct: 100, left: 0 });
    },
    after(w) {
      D().ensure(w);
      const d = w.dhcp, s = d.scopes[0];
      d.leases = d.leases.filter(L => L.live);
      for (const h of TABS) if (!d.leases.some(L => L.host === h) && !d.waiting.some(x => x.host === h)) d.waiting.push({ host: h, mac: D().macFor(h) });
      s.lease = DAY; s.state = 'Active';
      D().grant(w);
      d.bumped = [];
    },
    checks: [
      { label: 'The leases of devices that left are deleted', test: w => !stale(w).length, fail: w => `These devices are gone but still hold addresses: ${and(stale(w).map(L => `${L.host} (${L.ip})`))}. Delete their leases.` },
      { label: 'Devices that are still here kept their addresses', test: w => !w.dhcp.bumped.length,
        fail: w => `You deleted the lease of ${and(w.dhcp.bumped)}, which ${w.dhcp.bumped.length > 1 ? 'were' : 'was'} still in use and dropped off the network until it asked again (a till in the middle of a sale!). Only delete leases of devices that are really gone.` },
      { label: 'All 3 delivery tablets have an address', test: w => TABS.every(h => w.dhcp.leases.some(L => L.host === h)), fail: w => `${and(TABS.filter(h => !w.dhcp.leases.some(L => L.host === h)))} still ${TABS.filter(h => !w.dhcp.leases.some(L => L.host === h)).length > 1 ? 'have' : 'has'} no address. They get one as soon as the pool has room.` },
      { label: 'Leases last between 1 hour and 1 day', test: w => { const l = D().scope(w).lease; return l >= HOUR && l <= DAY; },
        fail: w => { const l = D().scope(w).lease; return !l ? 'Leases are Unlimited now, so an address would never come back! Set the lease duration to 1 day.' : l < HOUR ? `Leases last only ${D().fmtSpan(l)}. Devices would spend their day renewing. Use 1 day.` : `Leases still last ${D().fmtSpan(l).replace(/^(\d+)\.00:00:00$/, '$1 days')}. Set the lease duration to 1 day (1.00:00:00) so visitors\' addresses come back quickly.`; } },
      { label: 'The pool never lends a fixed address', test: w => !D().clashes(w).length,
        fail: w => { const c = D().clashes(w); return `The pool now lends ${c.length} address${c.length > 1 ? 'es' : ''} that something already has as a fixed address (like ${and(c.slice(0, 3).map(ip => `${ip}, ${D().STATIC_NAME(ip)}`))}). Two devices with one address both break. Keep 10.0.0.20 - 10.0.0.79 excluded.`; } },
      { label: 'The scope is active', test: w => D().scope(w).state === 'Active', fail: 'The scope Mochi Co LAN is deactivated, so nobody new gets an address. Right-click it > Activate.' },
    ],
    targets: ['dhcp:*'], verify: ['dhcp:scope'],
    quickFn: w => { SEC.read(w, 'dhcp:scope', 'check'); const s = D().scope(w), st = D().stats(w);
      return [`Scope ${s.id} (${s.state}): ${st.inUse} of ${st.total} addresses in use (${st.pct}%), leases last ${D().fmtSpan(s.lease)}`, `Gone but still leased: ${stale(w).map(L => L.host).join(', ') || 'none'}`,
        ...TABS.map(h => { const L = w.dhcp.leases.find(x => x.host === h); return `   ${h}  ${L ? L.ip : '169.254.x.x (no lease)'}`; })]; },
    chips: ['10.0.0.0', 'POPUP-READER', '10.0.0.93', '10.0.0.99', '1.00:00:00'],
  };

  // ---------------- t42: someone changed DNS ----------------
  const ATT = { ip: '10.0.0.88', ws: 'MENUBOARD-01', lid: '0x7A31C2', wpad: '203.0.113.80', dns: '203.0.113.53' };
  const t42 = {
    id: 't42', ch: 14, num: 1042, npc: 'saffron', title: 'Something odd in DNS',
    from: 'Saffron Whiskerton, SOC Lead',
    body: 'Defender caught FRONT-PC-01 downloading a proxy file (wpad.dat) from 203.0.113.80, and the Sugar Supply order page looks wrong. Both are about names. Find what changed in DNS and who did it, undo it, and lock the account (disable, don\'t delete).',
    need: ['Read the DNS audit log in Event Viewer: what changed, and which account did it?', 'Find where that account signed in from (Security log), and which device has that address (DHCP leases).', 'Undo all three changes: the wpad record, the block list, and the sugarsupply.example conditional forwarder.', 'Disable the account and take it out of DnsAdmins. Don\'t delete it: it\'s evidence.'],
    intro: ['We have a problem, and I think it lives in DNS.', 'Defender just caught FRONT-PC-01 downloading a proxy settings file, wpad.dat, from 203.0.113.80. Nobody we know owns that address.', 'And Dumpling says the Sugar Supply order page "looks a bit off" today. Two problems, both about names.', 'DNS keeps an audit log of every change. Find out what changed and who did it, undo it, and lock the account. Disable, don\'t delete: I want it as evidence.'],
    waiting: ['Anything in the DNS audit log? Every minute, more PCs might pick up that proxy file.'],
    thanks: ['The menu board account. "The vendor needed DnsAdmins"... for a menu.', 'wpad is blocked again, Sugar Supply resolves to their real server, and the account is locked but kept. Clean work. I\'m writing this one up for Marsha.'],
    lesson: {
      title: 'Who changed DNS? Find it, undo it, lock it',
      why: ['Whoever controls DNS decides where every computer goes. Members of DnsAdmins can change any record, so attackers love those accounts. Here a menu board\'s service account was put in DnsAdmins "because the vendor asked", and someone used it.',
        'Three changes: a wpad record (browsers that "automatically detect settings" ask for wpad, then send their web traffic through that server), wpad taken off the global query block list that normally stops exactly that, and a conditional forwarder that sends lookups for Sugar Supply to a strange DNS server.',
        'The DNS audit log says what changed and who did it. The Security log says where they signed in from. Undo all three changes, then disable the account and take it out of DnsAdmins. Disable, don\'t delete: the account is evidence.'],
      words: [['DnsAdmins', 'The group that can change everything in DNS. Keep it empty, or nearly.'], ['WPAD', 'Web Proxy Auto-Discovery: browsers look up a name called wpad to find proxy settings.'], ['Global query block list', 'Names DNS refuses to answer, even if a record exists. wpad and isatap are on it by default.'], ['Conditional forwarder', 'A rule that sends lookups for one domain to a chosen DNS server, and trusts its answers.']],
      guiLabel: 'Event Viewer, DHCP, DNS Manager, PowerShell and AD Users and Computers', guiApp: 'eventvwr',
      gui: ['Event Viewer > Applications and Services Logs > Microsoft-Windows-DNSServer/Audit. Read the newest events, and their User.', 'Event Viewer > Windows Logs > Security > Filter Current Log: 4624,5137. Open the svc-menuboard events: Source Network Address says where it signed in from.',
        'DHCP > Scope [10.0.0.0] > Address Leases: which device has 10.0.0.88?', 'DNS Manager > Forward Lookup Zones > mochi.local: right-click wpad > Delete > Yes.', 'DNS Manager > Conditional Forwarders: right-click sugarsupply.example > Delete > Yes.',
        'DNS Manager has no button for the block list. In PowerShell: `Set-DnsServerGlobalQueryBlockList -List wpad,isatap`', 'AD Users and Computers > Users: right-click svc-menuboard > Disable Account. Then open DnsAdmins > Members, select svc-menuboard > Remove.', 'Back in DNS Manager, click mochi.local to check.'],
      ps: ['# What changed, and when? The DNS audit log', "Get-WinEvent -LogName 'Microsoft-Windows-DNSServer/Audit' | Format-List TimeCreated,Id,Message",
        '# Who did it, and from where? The Security log', "Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624,5137} | Where-Object Message -match 'svc-menuboard' | Format-List TimeCreated,Id,Message",
        '# Undo the three changes', 'Remove-DnsServerResourceRecord -ZoneName mochi.local -RRType A -Name wpad -Force', 'Set-DnsServerGlobalQueryBlockList -List wpad,isatap', 'Remove-DnsServerZone -Name sugarsupply.example -Force',
        '# Lock the account, keep it as evidence', 'Disable-ADAccount svc-menuboard', 'Remove-ADGroupMember DnsAdmins -Members svc-menuboard -Confirm:$false'],
      check: ['Resolve-DnsName orders.sugarsupply.example', 'Get-DnsServerGlobalQueryBlockList', 'Get-ADUser svc-menuboard | Select-Object Name,Enabled', 'Get-DnsServerResourceRecord -ZoneName mochi.local -RRType A'],
      note: 'Kiwi will wipe and set up the menu board again tomorrow, and give the vendor a new account with only the rights it needs (none in DNS). In a real incident you\'d also check every other change that account could have made.',
    },
    findings: [
      { q: 'Which account made the changes?', opts: ['svc-menuboard, the menu boards\' service account', 'Administrator', 'Kiwi (kbyteworth)'], a: 0, why: 'The User of the new events in the DNS audit log, and Account Name in the Security log\'s 5137 events, both say svc-menuboard.' },
      { q: 'Where did svc-menuboard sign in from?', opts: ['10.0.0.88: MENUBOARD-01, the menu board by the counter', '203.0.113.80, the wpad server', 'DC01 itself'], a: 0, why: 'The 4624 event says Source Network Address 10.0.0.88, and DHCP\'s Address Leases show 10.0.0.88 is MENUBOARD-01.' },
      { q: 'Why is a wpad record pointing outside so dangerous?', opts: ['Browsers that "automatically detect settings" ask for wpad, then send their web traffic through that server', 'wpad is the name of a virus', 'It makes DNS slower'], a: 0, why: 'WPAD tells browsers which proxy to use. A fake one sends everybody\'s web traffic through the attacker. That\'s why wpad is on the block list by default.' },
      { q: 'What did the sugarsupply.example conditional forwarder do?', opts: ['Sent every lookup for our supplier to 203.0.113.53, which answered with a fake site', 'Blocked Sugar Supply\'s emails', 'Nothing: forwarders only make DNS faster'], a: 0, why: 'DC01 trusted 203.0.113.53 for that whole domain, so orders.sugarsupply.example led to 203.0.113.81 instead of the real 198.51.100.201.' },
    ],
    setup(w) {
      D().ensure(w);
      const u = menuAccount(w, true);
      const t0 = Date.now() - 6 * HOUR - 12 * MIN, sub = { subj: SVC, lid: ATT.lid };
      u.lastLogon = t0;
      SEC.addEvent(w, 'Security', 4624, t0, { user: SVC, ip: ATT.ip, ws: ATT.ws, port: 49822, type: 3, lid: ATT.lid });
      D().addRecord(w, Z, { name: 'wpad', type: 'A', data: ATT.wpad, ttl: 3600 }, 'story');
      D().audit(w, 515, { type: '1 (A)', name: 'wpad.mochi.local', ttl: 3600, rdata: ATT.wpad, zone: Z }, SVC, t0 + 2 * MIN);
      SEC.addEvent(w, 'Security', 5137, t0 + 2 * MIN + 400, Object.assign({ dn: 'DC=wpad,DC=mochi.local,CN=MicrosoftDNS,DC=DomainDnsZones,DC=mochi,DC=local', cls: 'dnsNode', guid: '9b1e4c27-3f80-4d6a-a2c5-71e0d8b34f62', corr: 'c4a81f3e-55d2-4b97-8e06-3a9f2b71c0d4' }, sub));
      D().setGqbl(w, { list: ['isatap'] }, 'story');
      D().audit(w, 541, { setting: 'GlobalQueryBlockList', scope: '.', value: 'isatap' }, SVC, t0 + 3 * MIN);
      D().addCondFwd(w, 'sugarsupply.example', [ATT.dns], 'story');
      SEC.addEvent(w, 'Security', 5137, t0 + 5 * MIN, Object.assign({ dn: 'DC=sugarsupply.example,CN=MicrosoftDNS,DC=DomainDnsZones,DC=mochi,DC=local', cls: 'dnsZone', guid: '2d7f0a95-c3e1-4b58-9f24-6e8b1d0c7a33', corr: '7e3b9d12-08a4-4f6c-b1e7-5c2a9f40d816' }, sub));
      SEC.addEvent(w, 'Security', 4634, t0 + 7 * MIN, { user: SVC, lid: ATT.lid });
    },
    after(w) {
      D().ensure(w);
      const u = menuAccount(w, false);
      D().removeRecords(w, Z, 'wpad', 'A', null, 'story');
      const g = w.dns.gqbl; if (!g.enable || !g.list.includes('wpad') || !g.list.includes('isatap')) D().setGqbl(w, { enable: true, list: ['wpad', 'isatap'] }, 'story');
      D().removeZone(w, 'sugarsupply.example', 'story');
      u.enabled = false;
      const da = A.findGroup(w, 'DnsAdmins'); da.members = da.members.filter(x => x !== u.id);
    },
    checks: [
      { label: 'The fake wpad record is gone', test: w => !at(w, Z, 'wpad').length, fail: w => `wpad.mochi.local still points to ${and(aOf(w, 'wpad')) || 'something'}. Delete that record in mochi.local.` },
      { label: 'DNS blocks wpad and isatap again', test: w => { const g = w.dns.gqbl; return g.enable && ['wpad', 'isatap'].every(x => g.list.includes(x)); },
        fail: w => { const g = w.dns.gqbl; return !g.enable ? 'The global query block list is switched off. Turn it back on: Set-DnsServerGlobalQueryBlockList -Enable $true' : `The global query block list only has ${and(g.list) || 'nothing'}. Put wpad and isatap on it: Set-DnsServerGlobalQueryBlockList -List wpad,isatap (DNS Manager has no button for this).`; } },
      { label: 'The sugarsupply.example forwarder is gone', test: w => !fwdZone(w), fail: 'Conditional Forwarders still sends sugarsupply.example to 203.0.113.53, a server we don\'t know. Delete it, and DC01 asks its normal forwarders again.' },
      { label: 'svc-menuboard is disabled', test: w => !U(w, SVC) || !U(w, SVC).enabled, fail: 'svc-menuboard is still turned on. Disable it.' },
      { label: 'svc-menuboard isn\'t in DnsAdmins', test: w => !inGroup(w, SVC, 'DnsAdmins'), fail: 'svc-menuboard is still in DnsAdmins, so it can still change DNS. Remove it from the group.' },
      { label: 'svc-menuboard still exists (evidence)', test: w => !!U(w, SVC), fail: 'svc-menuboard was deleted. We needed it as evidence: disable, don\'t delete.' },
      { label: 'Normal DNS still works', test: w => coreOk(w) && ['1.1.1.1', '9.9.9.9'].every(x => w.dns.fwd.includes(x)) && !!A.findGroup(w, 'DnsAdmins'),
        fail: w => !coreOk(w) ? `${and(coreMissing(w))} ${coreMissing(w).length > 1 ? 'are' : 'is'} gone from mochi.local! Computers find DC01 with those records.` : !A.findGroup(w, 'DnsAdmins') ? 'You deleted the DnsAdmins group. DNS needs it: just take svc-menuboard out of it.' : `DC01's normal forwarders (1.1.1.1 and 9.9.9.9) were changed to ${and(w.dns.fwd) || 'nothing'}, so internet names stop working. Put them back: Set-DnsServerForwarder -IPAddress 1.1.1.1,9.9.9.9` },
      { label: 'You read the DNS audit log', test: (w, c) => toolLog(w, c, 'evt:' + D().AUDIT), fail: 'Read the DNS audit log (Event Viewer > Applications and Services Logs > Microsoft-Windows-DNSServer/Audit). It shows every change and who made it.' },
    ],
    targets: ['dns:*', SVC, 'g:dnsadmins'], verify: ['dns:zone:mochi.local'],
    quickFn: w => { D().readZone(w, Z, 'check'); const u = U(w, SVC), g = w.dns.gqbl, f = fwdZone(w);
      return [`wpad.mochi.local: ${at(w, Z, 'wpad').length ? 'record EXISTS (' + aOf(w, 'wpad').join(', ') + ')' : 'no record'}`, `Global query block list: ${g.enable ? g.list.join(', ') || '(empty)' : 'switched OFF'}`,
        `Conditional forwarder sugarsupply.example: ${f ? 'EXISTS, sends to ' + f.masters.join(', ') : 'gone'}`, `svc-menuboard: ${u ? (u.enabled ? 'ENABLED' : 'disabled') + (inGroup(w, SVC, 'DnsAdmins') ? ', in DnsAdmins' : ', not in DnsAdmins') : 'DELETED'}`]; },
    chips: ['svc-menuboard', 'DnsAdmins', 'wpad', 'sugarsupply.example', '203.0.113.80', '10.0.0.88'],
  };

  // ---------------- the chapter ----------------
  const ART = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M24 54h16" stroke="#4a3352" stroke-width="2.5" stroke-linecap="round"/><rect x="29.5" y="12" width="5" height="42" rx="1.5" fill="#c9a07a" stroke="#4a3352" stroke-width="2.5"/>'
    + '<path d="M15 17h25l6 5.5-6 5.5H15z" fill="#8fc9ff" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><path d="M49 32H24l-6 5.5 6 5.5h25z" fill="#ffb3cf" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/>'
    + '<path d="M20 22.5h12M27 37.5h14" stroke="#4a3352" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 2.5"/><circle cx="32" cy="10.5" r="3" fill="#ffd77a" stroke="#4a3352" stroke-width="2"/></svg>';
  TK.addChapter({ n: 14, name: 'Name that host', blurb: 'DNS and DHCP: every device needs an address, and every address a name', sticker: 'signpost', job: 'Network Administrator', art: ART }, [t40, t41, t42], {
    job: { emoji: 'signpost', does: 'Keeps the network itself working: lends addresses with DHCP, keeps DNS names right, and looks after switches, Wi-Fi and firewalls. When "the internet is down", they find out why.',
      tools: 'DNS Manager, the DHCP console, PowerShell (DnsServer and DhcpServer modules), nslookup, ping, Event Viewer', certs: 'CompTIA Network+, Cisco CCNA, Microsoft Windows Server Hybrid Administrator (AZ-800 and AZ-801)' },
    apps: ['dns', 'dhcp'],
    guides: [
      { id: 'dns', app: 'dns', title: 'DNS Manager', open: 'the <b>DNS</b> icon on DC01\'s desktop, or Start > type <b>dnsmgmt.msc</b>.',
        html: `<p><b>DNS</b> turns names into addresses. DC01 is Mochi Co.'s DNS server: every PC asks it.</p>
          <ul><li><b>Forward Lookup Zones</b> turn names into addresses. <b>mochi.local</b> is ours. A <b>Host (A)</b> record is a name and its IPv4 address. An <b>Alias (CNAME)</b> points one name at another name.</li><li><b>Reverse Lookup Zones</b> do the opposite. In <b>0.0.10.in-addr.arpa</b>, the <b>Pointer (PTR)</b> record listed as 10.0.0.70 says which name has that address.</li><li>Right-click a zone > <b>New Host (A or AAAA)...</b> to add a name. Tick <b>Create associated pointer (PTR) record</b> to make the reverse record too. Right-click a record > <b>Delete</b> removes it.</li><li>Records with a <b>Timestamp</b> were registered by the computer itself. <b>static</b> ones were made by a person.</li><li><b>Conditional Forwarders</b> send lookups for one domain to a DNS server you choose. Only add them for partners you trust.</li><li>Leave the <b>_tcp</b>, <b>_udp</b> and <b>dc01</b> records alone: that's how computers find the domain controller to sign in.</li><li>Who changed what? <b>Event Viewer</b> > Applications and Services Logs > <b>Microsoft-Windows-DNSServer/Audit</b>.</li></ul>`,
        ps: ['Resolve-DnsName pos.mochi.local', 'Get-DnsServerResourceRecord -ZoneName mochi.local', 'Add-DnsServerResourceRecordA -ZoneName mochi.local -Name pos -IPv4Address 10.0.0.70 -CreatePtr', 'Get-DnsServerGlobalQueryBlockList'] },
      { id: 'dhcp', app: 'dhcp', title: 'DHCP', open: 'the <b>DHCP</b> icon on DC01\'s desktop, or Start > type <b>dhcpmgmt.msc</b>.',
        html: `<p><b>DHCP</b> lends addresses to devices without a fixed one: phones, tills, tablets. Each loan is a <b>lease</b>.</p>
          <ul><li><b>Scope [10.0.0.0] Mochi Co LAN</b> is our network. <b>Address Pool</b> shows the range it lends and the <b>exclusions</b> it must skip (the fixed addresses of PCs, servers and the printer).</li><li><b>Address Leases</b> shows who has which address, and until when. Ctrl+click picks several, then <b>Delete</b>. Only delete leases of devices that are really gone.</li><li><b>Reservations</b> give one device the same address every time, matched by its MAC address.</li><li>Right-click the scope > <b>Properties</b> for the range and the <b>lease duration</b>. Short leases suit places with lots of visitors. <b>Display Statistics</b> shows how full it is.</li><li>A device showing <b>169.254.x.x</b> got no answer from DHCP. Is the pool full?</li></ul>`,
        ps: ['Get-DhcpServerv4ScopeStatistics', 'Get-DhcpServerv4Lease -ScopeId 10.0.0.0', 'Remove-DhcpServerv4Lease -IPAddress 10.0.0.93', 'Set-DhcpServerv4Scope -ScopeId 10.0.0.0 -LeaseDuration 1.00:00:00'] },
    ],
  });

  // ---------------- change-log names and ticket notes ----------------
  const TN = t => (D().TYPES[t] || [0, t])[1];
  // Records in a reverse zone are named by their address, like DNS Manager shows them (70 in 0.0.10.in-addr.arpa is 10.0.0.70).
  const recName = (zn, n) => { const f = n === '@' ? zn : `${n}.${zn}`; return /\.in-addr\.arpa$/.test(zn) && n !== '@' ? f.replace(/\.in-addr\.arpa$/, '').split('.').reverse().join('.') : f; };
  TK.addLabel((w, s) => {
    let m;
    if ((m = s.match(/^dns:rec:([^:]+):(.+):([A-Z]+)$/))) return `the DNS record ${recName(m[1], m[2])} (${m[3]})`;
    if ((m = s.match(/^dns:zone:(.+)$/))) return `the DNS zone ${m[1]}`;
    if (s === 'dns:server') return 'the DNS server settings';
    if (s === 'dns:gqbl') return 'the DNS global query block list';
    if (s === 'dns:forwarders') return 'DC01\'s DNS forwarders';
    if (s === 'dhcp:scope') return 'the DHCP scope';
    if ((m = s.match(/^dhcp:scope:(.+)$/))) return `the DHCP scope ${m[1]}`;
    if ((m = s.match(/^dhcp:lease:(.+)$/))) return `the DHCP lease for ${m[1]}`;
    if ((m = s.match(/^dhcp:excl:(.+)$/))) return `the DHCP exclusion ${m[1].replace('-', ' - ')}`;
    return null;
  });
  if (TK.addNote) TK.addNote((w, e) => {
    const s = String(e.id); let m;
    if ((m = s.match(/^dns:rec:([^:]+):(.+):([A-Z]+)$/))) {
      const nm = recName(m[1], m[2]), d = String(e.d || '').replace(/\.$/, '');
      return e.op === 'create' ? `Made the ${TN(m[3])} record ${nm} (${d}).` : e.op === 'delete' ? `Deleted the ${TN(m[3])} record ${nm} (${d}).` : `Changed ${nm} to ${d}.`;
    }
    if ((m = s.match(/^dns:zone:(.+)$/))) return e.op === 'delete' ? `Deleted the ${e.d === 'Forwarder' ? 'conditional forwarder' : 'DNS zone'} ${m[1]}.` : e.op === 'create' ? `Made the conditional forwarder ${m[1]}.` : null;
    if (s === 'dns:gqbl') return `Set DNS's global query block list (${e.d}).`;
    if (s === 'dns:forwarders') return `Set DC01's DNS forwarders to ${e.d || 'nothing'}.`;
    if ((m = s.match(/^dhcp:lease:(.+)$/))) { const h = String(e.d || ''); return /^POPUP-READER-\d+$/.test(h) ? 'Deleted the DHCP leases of the pop-up market card readers (POPUP-READER-xx).' : `Deleted the DHCP lease of ${h || m[1]} (${m[1]}).`; }
    if ((m = s.match(/^dhcp:scope:(.+)$/))) return `Changed the DHCP scope ${m[1]}: ${e.d}.`;
    if ((m = s.match(/^dhcp:excl:(.+)$/))) return `${e.op === 'delete' ? 'Removed' : 'Added'} the DHCP exclusion range ${m[1].replace('-', ' - ')}.`;
    return null;
  });
})();
