// tools.js: the network tools that certifications unlock (no screens here, just the data and the rules).
//   Wi-Fi Analyzer (CompTIA Network+): Mochi Co.'s access points, and every Wi-Fi network they can hear.
//   Vulnerability Scanner (CompTIA Security+; web checks with CompTIA PenTest+): finds known weaknesses on the office network.
// Both tools only LOOK. The scanner refuses anything outside 10.0.0.0/24, and nothing here attacks, jams or logs in to anything.
// Fixes happen in the real tools: Windows Defender Firewall, Group Policy, AD Users and Computers.
// Change log ids: wifi:scan (read), wifi:ap:<id>, wifi:net:<id>, wifi:wids, vuln:scan (read), vuln:finding:<key> (read), scope:<target> (attempt).
(function () {
  'use strict';
  const A = window.AD, SEC = window.SEC;
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const stamp = (w, id, op, by, d) => SEC.stamp(w, id, op, by || 'tools', d);

  // ================================================================
  // WI-FI
  // ================================================================
  // Mochi Co.'s three access points. ch24 = the 2.4 GHz channel, ch5 = the 5 GHz channel, on5 = is the 5 GHz radio on.
  const AP_SEED = [
    { id: 'ap1', name: 'AP-OFFICE', room: 'Open office', mac: '9C:05:D6:2A:10:01', ch24: 1, ch5: 36, on5: true, clients: [9, 14] },
    { id: 'ap2', name: 'AP-IT', room: 'IT room', mac: '9C:05:D6:2A:10:02', ch24: 6, ch5: 44, on5: true, clients: [2, 6] },
    { id: 'ap3', name: 'AP-BREAK', room: 'Break room', mac: '9C:05:D6:2A:10:03', ch24: 11, ch5: 149, on5: true, clients: [4, 7] },
  ];
  // How loud each of our access points hears the others on 2.4 GHz (5 GHz is about 7 dB quieter: it doesn't go through walls as well).
  const OURS_HEAR = { ap1: { ap2: -63, ap3: -80 }, ap2: { ap1: -63, ap3: -67 }, ap3: { ap1: -80, ap2: -67 } };
  // Wi-Fi networks that aren't ours. hear = signal at each of our access points (dBm: -40 is very close, -90 is barely there).
  const NEARBY_SEED = [
    { id: 'nb1', ssid: 'NoodleNook-Guest', mac: '50:91:E3:3C:01:A0', vendor: 'Pawnet Systems', band: '2.4', ch: 1, sec: 'WPA2-Personal', hear: { ap1: -87, ap2: -78, ap3: -58 }, cls: 'friendly',
      about: 'The noodle shop next door. Their router is on the other side of the break room wall.' },
    { id: 'nb2', ssid: 'BobaBarn', mac: 'D8:3A:DD:41:7C:12', vendor: 'Kumo Wireless', band: '2.4', ch: 11, sec: 'WPA2-Personal', hear: { ap1: -71, ap2: -85, ap3: -90 }, cls: 'friendly',
      about: 'The bubble tea shop across the street from the open office.' },
    { id: 'nb3', ssid: 'NoodleNook-5G', mac: '50:91:E3:3C:01:B0', vendor: 'Pawnet Systems', band: '5', ch: 157, sec: 'WPA2-Personal', hear: { ap1: -92, ap2: -84, ap3: -66 }, cls: 'friendly',
      about: 'The noodle shop\'s 5 GHz network.' },
  ];
  const ROGUE = { id: 'rg1', ssid: 'MochiCo', mac: 'E4:5F:01:BE:EE:77', vendor: 'TinyTrip Travel Router', band: '2.4', ch: 6, sec: 'Open', hear: { ap1: -84, ap2: -71, ap3: -39 }, cls: null,
    about: 'Not one of our access points. Same name as our Wi-Fi, but no password.' };
  const HOTSPOT = { id: 'hs1', ssid: 'Pip\'s Pixel', mac: 'A2:11:5C:0D:44:9E', vendor: '(randomized MAC)', band: '2.4', ch: 6, sec: 'WPA3-Personal', hear: { ap1: -88, ap2: -82, ap3: -61 }, cls: null,
    about: 'A phone hotspot. The MAC address is randomized, like modern phones do.' };
  const SSIDS = [{ name: 'MochiCo', sec: 'WPA3-Enterprise', vlan: 'Staff (VLAN 10)', who: 'Staff sign in with their Mochi Co. account' },
    { name: 'MochiCo-Guest', sec: 'WPA2-Personal', vlan: 'Guest (VLAN 50, internet only)', who: 'Customers in the cafe. The password is on the menu board' }];
  const CH24 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], CH5 = [36, 40, 44, 48, 149, 153, 157, 161];
  const LOUD = -75; // a neighbor louder than this on your channel is a problem
  const HEARD = -82; // quieter than this barely matters

  function wifiSeed(w) {
    w.wifi = { aps: JSON.parse(JSON.stringify(AP_SEED)), nearby: JSON.parse(JSON.stringify(NEARBY_SEED)), wids: true, lastScan: 0 };
  }
  const apById = (w, id) => w.wifi.aps.find(a => a.id === id || lc(a.name) === lc(id)) || null;
  const net = (w, id) => w.wifi.nearby.find(n => n.id === id) || null;
  // Every radio we can see, ours included, with its signal as heard from `from` (an access point id, or 'kali' for the USB adapter in the IT room).
  function radios(w) {
    const out = [];
    for (const ap of w.wifi.aps) {
      out.push({ id: ap.id + '-24', ours: true, ap, ssid: 'MochiCo', also: 'MochiCo-Guest', mac: ap.mac, vendor: 'Sprinkle Networks', band: '2.4', ch: ap.ch24, sec: 'WPA3-Enterprise', cls: 'ours' });
      if (ap.on5) out.push({ id: ap.id + '-5', ours: true, ap, ssid: 'MochiCo', also: 'MochiCo-Guest', mac: ap.mac.slice(0, -2) + (parseInt(ap.mac.slice(-2), 16) + 16).toString(16).toUpperCase().padStart(2, '0'), vendor: 'Sprinkle Networks', band: '5', ch: ap.ch5, sec: 'WPA3-Enterprise', cls: 'ours' });
    }
    for (const n of w.wifi.nearby) out.push(Object.assign({ ours: false }, n));
    return out;
  }
  function rssiAt(r, from) {
    const src = from === 'kali' ? 'ap2' : from;
    let v;
    if (r.ours) { if (r.ap.id === src) return from === 'kali' ? (r.band === '5' ? -44 : -38) : null; v = (OURS_HEAR[src] || {})[r.ap.id]; if (v == null) return null; if (r.band === '5') v -= 7; }
    else v = r.hear[src];
    if (v == null) return null;
    return from === 'kali' ? v + 2 : v;
  }
  function heard(w, from) { return radios(w).map(r => Object.assign({}, r, { rssi: rssiAt(r, from) })).filter(r => r.rssi !== null || (r.ours && r.ap.id === from)); }
  // Where a radio is loudest: that's the room it's in.
  function loudest(w, r) {
    let best = null;
    for (const ap of w.wifi.aps) { const v = rssiAt(r, ap.id); if (v != null && (!best || v > best.rssi)) best = { ap, rssi: v }; }
    return best;
  }
  const overlap = (a, b) => a !== b && Math.abs(a - b) < 5;
  // How healthy one of our access points' 2.4 GHz radio is: who shares its channel (co), who overlaps it (adj), and how busy the air is.
  function apHealth(w, ap) {
    const others = heard(w, ap.id).filter(r => r.band === '2.4' && r.rssi != null && r.rssi >= HEARD && !(r.ours && r.ap.id === ap.id));
    const co = others.filter(r => r.ch === ap.ch24), adj = others.filter(r => overlap(r.ch, ap.ch24));
    const air = Math.min(96, 16 + co.reduce((a, r) => a + (r.rssi >= -70 ? 22 : 12), 0) + adj.reduce((a, r) => a + (r.rssi >= -70 ? 34 : 20), 0));
    const status = adj.length ? 'Interference' : co.some(r => r.rssi >= LOUD) ? 'Busy' : 'Good';
    const why = adj.length ? `Channel ${ap.ch24} overlaps ${adj.map(r => `${r.ours ? r.ap.name : r.ssid} (channel ${r.ch})`).join(', ')}. Overlapping channels garble each other.`
      : co.some(r => r.rssi >= LOUD) ? `Sharing channel ${ap.ch24} with ${co.filter(r => r.rssi >= LOUD).map(r => r.ours ? r.ap.name : r.ssid).join(', ')}. They have to take turns.` : 'No loud neighbors on or near this channel.';
    return { co, adj, air, status, why };
  }
  const clientsOf = ap => ap.on5 ? ap.clients.slice() : [ap.clients[0] + ap.clients[1], 0];
  function wifiScan(w, from, by) { w.wifi.lastScan = Date.now(); stamp(w, 'wifi:scan', 'read', by || 'wifi', from); return heard(w, from); }
  function setAp(w, ap, attrs, by) {
    const ch = Object.keys(attrs).filter(k => ap[k] !== attrs[k]);
    if (!ch.length) return false;
    for (const k of ch) ap[k] = attrs[k];
    stamp(w, 'wifi:ap:' + ap.id, 'set', by || 'wifi', ch.join(','));
    return true;
  }
  function classify(w, n, cls, by) { if (!n || n.cls === cls) return false; n.cls = cls; stamp(w, 'wifi:net:' + n.id, 'set', by || 'wifi', cls || 'unclassified'); return true; }
  function setWids(w, on, by) { if (w.wifi.wids === !!on) return false; w.wifi.wids = !!on; stamp(w, 'wifi:wids', on ? 'enable' : 'disable', by || 'wifi'); return true; }
  // Rogue access points the controller would warn about: networks using our name that aren't ours, not yet marked Rogue.
  const rogueAlerts = w => w.wifi.nearby.filter(n => /^mochico/i.test(n.ssid) && n.cls !== 'rogue');

  // ================================================================
  // VULNERABILITY SCANNER
  // ================================================================
  const SEVS = ['Critical', 'High', 'Medium', 'Low', 'Info'];
  const sevOf = cvss => cvss >= 9 ? 'Critical' : cvss >= 7 ? 'High' : cvss >= 4 ? 'Medium' : cvss > 0 ? 'Low' : 'Info';
  const ipNum = s => { const m = String(s).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; };
  const numIp = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const inScope = ip => { const n = ipNum(ip); return n != null && (n >>> 8) === (ipNum('10.0.0.0') >>> 8); };
  const SCOPE_TEXT = ['In scope: 10.0.0.0/24 (the Mochi Co. office network). That\'s it.', 'Out of scope: everything else, including vendors\' websites and cloud services like mochi-pos.example and sugarsupply.example.',
    'Never log in with passwords you find, and never open files that might hold them. Write it down and report it.', 'Tell Kiwi right away about anything Critical. Don\'t wait for the report.'];
  // "10.0.0.0/24", "10.0.0.31-40", "10.0.0.10", "dc01", "10.0.0.10, 10.0.0.60" -> { ips, out: [specs outside the scope], bad: [specs it can't read] }
  function parseTargets(w, spec) {
    const ips = new Set(), out = [], bad = [];
    for (const part of String(spec || '').split(/[\s,]+/).filter(Boolean)) {
      let m;
      if ((m = part.match(/^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/))) {
        const b = ipNum(m[1]), k = +m[2]; if (b == null || k > 32) { bad.push(part); continue; }
        const mask = k === 0 ? 0 : (~0 << (32 - k)) >>> 0, start = (b & mask) >>> 0, n = 2 ** (32 - k);
        if (!inScope(numIp(start)) || !inScope(numIp(start + n - 1))) { out.push(part); continue; }
        for (let i = 0; i < n; i++) ips.add(numIp(start + i));
        continue;
      }
      if ((m = part.match(/^(\d+\.\d+\.\d+\.)(\d{1,3})-(\d{1,3})$/))) {
        const a = +m[2], z = +m[3]; if (a > 255 || z > 255 || z < a) { bad.push(part); continue; }
        if (!inScope(m[1] + a)) { out.push(part); continue; }
        for (let i = a; i <= z; i++) ips.add(m[1] + i);
        continue;
      }
      const ip = ipNum(part) != null ? part : (window.KALI ? window.KALI.dnsA(w, part) : null);
      if (!ip) { bad.push(part); continue; }
      if (!inScope(ip)) { out.push(part); continue; }
      ips.add(ip);
    }
    return { ips: [...ips].sort((a, b) => ipNum(a) - ipNum(b)), out, bad };
  }
  const EXPECTED_DA = ['administrator', 'kbyteworth'];
  const portsOf = h => (h ? h.ports.map(p => p[0]) : []);
  const DESKTOP_OUS = () => [['Desktops', A.OU.desktops], ['Laptops', A.OU.laptops]].filter(x => x[1]);
  // Every check the scanner knows. find(w, hosts, opts) returns where it found the problem: [{ ip, host, detail }].
  const CHECKS = [
    { key: 'cam-firmware', cvss: 9.8, title: 'Camera firmware from 2021 with known critical flaws', tool: null,
      what: 'The camera\'s web page says it runs MeowCam firmware 1.2 (2021), and the vendor lists critical security fixes since then. It also streams video to the internet 24/7.',
      why: 'Old camera firmware is a favorite way in: known holes let anyone on the network take a camera over and use it as a base to attack everything else.',
      fix: 'Find who owns it and take it off the work network. Cameras that are allowed belong on their own VLAN, with updated firmware and a strong password.',
      find: (w, hs) => hs.filter(h => h.kind === 'cam').map(h => ({ ip: h.ip, host: 'MeowCam', detail: 'HTTP banner: MeowCam httpd 1.2' })) },
    { key: 'telnet', cvss: 8.8, title: 'Telnet server is reachable', tool: 'wf', toolName: 'Windows Defender Firewall',
      what: 'Port 23 (Telnet) answers on DC01.', why: 'Telnet is from the 1980s. User names, passwords and everything typed travel as plain text that anyone on the network can read. SSH and PowerShell remoting replaced it long ago.',
      fix: 'In Windows Defender Firewall on DC01, disable the inbound rule that allows port 23 (and remove the Telnet Server feature).',
      find: (w, hs) => hs.filter(h => h.kind === 'dc' && portsOf(h).includes(23)).map(h => ({ ip: h.ip, host: 'DC01', detail: '23/tcp open telnet' })) },
    { key: 'ftp', cvss: 7.5, title: 'FTP sends passwords as plain text', tool: 'wf', toolName: 'Windows Defender Firewall',
      what: 'Port 21 (FTP) answers on DC01.', why: 'FTP has no encryption: the password and every file can be read by anyone who sees the traffic.',
      fix: 'In Windows Defender Firewall on DC01, disable the inbound rule that allows port 21.',
      find: (w, hs) => hs.filter(h => h.kind === 'dc' && portsOf(h).includes(21)).map(h => ({ ip: h.ip, host: 'DC01', detail: '21/tcp open ftp' })) },
    { key: 'rdp-laptop', cvss: 6.5, title: 'Remote Desktop open on a laptop', tool: 'gpmc', toolName: 'Group Policy Management',
      what: 'Port 3389 (Remote Desktop) is open on this laptop.', why: 'Laptops travel to cafes and hotels. An open Remote Desktop port is a door attackers knock on all day, trying passwords.',
      fix: 'In the Laptop Settings GPO, set "Allow users to connect remotely by using Remote Desktop Services" to Disabled.',
      find: (w, hs) => hs.filter(h => h.kind === 'laptop' && portsOf(h).includes(3389)).map(h => ({ ip: h.ip, host: h.name, detail: '3389/tcp open ms-wbt-server' })) },
    { key: 'http-8080', cvss: 0, title: 'Web server on an unusual port', tool: null, notWeb: true,
      what: 'Something answers web requests on port 8080 of this PC.', why: 'Test web servers left running on PCs are easy to forget. Turn on web checks to look at what it serves.',
      fix: 'Find out who started it and whether it\'s still needed.',
      find: (w, hs, o) => o.web ? [] : hs.filter(h => portsOf(h).includes(8080) && h.kind !== 'dc').map(h => ({ ip: h.ip, host: h.name || h.ip, detail: '8080/tcp open http' })) },
    { key: 'dirlist', cvss: 9.1, title: 'Web server lists a folder with a passwords file', tool: null, web: true,
      what: 'The web server on port 8080 shows a list of its files to anyone who asks. One folder, /backup/, holds old-passwords.xlsx and router-config.txt.',
      why: 'Anyone on the network (or the guest Wi-Fi, if it could reach it) can download them. Old passwords are often still in use somewhere.',
      fix: 'Stop the test web server, move the files somewhere safe, and change every password that was in that file. Don\'t open the file to "check": report it.',
      find: (w, hs, o) => o.web ? hs.filter(h => portsOf(h).includes(8080) && h.kind !== 'dc').map(h => ({ ip: h.ip, host: h.name || h.ip, detail: 'GET /backup/ -> 200 OK, "Directory listing for /backup/"' })) : [] },
    { key: 'printer-nopw', cvss: 8.1, title: 'Printer admin page has no password', tool: null, web: true,
      what: 'The printer\'s web page says its admin password is not set.', why: 'Anyone on the network can change the printer\'s settings, read its address book, or send every scan to their own email.',
      fix: 'Sign in to the printer\'s admin page and set a long admin password. Store it in the IT password manager.',
      find: (w, hs, o) => o.web && w.kali && w.kali.net.printerOpen ? hs.filter(h => h.kind === 'printer').map(h => ({ ip: h.ip, host: 'PRINTER-01', detail: 'GET / -> "Admin password: not set"' })) : [] },
    { key: 'printer-http', cvss: 3.5, title: 'Printer admin page also works without HTTPS', tool: null,
      what: 'The printer answers on port 80 (plain HTTP) as well as 443.', why: 'Anything typed into the admin page over plain HTTP, like its password, can be read on the network.',
      fix: 'Low risk on an office-only network. Plan it: turn off HTTP in the printer\'s settings, or redirect it to HTTPS.',
      find: (w, hs) => hs.filter(h => h.kind === 'printer' && portsOf(h).includes(80)).map(h => ({ ip: h.ip, host: 'PRINTER-01', detail: '80/tcp open http' })) },
    { key: 'router-cert', cvss: 3.7, title: 'Router uses a self-signed certificate', tool: null,
      what: 'The router\'s HTTPS page uses a certificate it made for itself.', why: 'Browsers can\'t prove they\'re talking to the real router, so people get used to clicking through warnings.',
      fix: 'Low risk. Plan it: give the router a certificate from the company\'s certificate authority.',
      find: (w, hs) => hs.filter(h => h.kind === 'router' && portsOf(h).includes(443)).map(h => ({ ip: h.ip, host: 'gateway', detail: 'Issuer: CN=Sprinkle Router (self-signed)' })) },
    // ---- credentialed checks (the scanner signs in to DC01 with an admin account and reads settings) ----
    { key: 'av-gpo', cvss: 9.1, title: 'Group Policy turns off antivirus', tool: 'gpmc', toolName: 'Group Policy Management', cred: true,
      what: 'A GPO sets "Turn off real-time protection" or "Turn off Microsoft Defender Antivirus" to Enabled.', why: 'Every computer that gets this policy stops checking files as they open. Malware walks right in. Attackers love to set this.',
      fix: 'In Group Policy Management, edit the GPO and set the setting back to Not Configured.',
      find: w => {
        const out = [];
        for (const [label, dn] of DESKTOP_OUS()) {
          const e = SEC.effective(w, dn);
          for (const k of ['DisableRealtimeMonitoring', 'DisableAntiSpyware']) {
            const v = e[k]; if (v && v.value && v.value.state === 'Enabled') out.push({ ip: '10.0.0.10', host: `GPO "${v.gpo}"`, detail: `${SEC.gpDef(k).name}: Enabled (applies to the ${label} OU)` });
          }
        }
        return out;
      } },
    { key: 'lockout', cvss: 7.5, title: 'Accounts never lock out', tool: 'gpmc', toolName: 'Group Policy Management', cred: true,
      what: 'The domain\'s "Account lockout threshold" is 0.', why: 'With no lockout, an attacker can guess passwords forever. That\'s how password sprays and brute force get in.',
      fix: 'In the Default Domain Policy, set Account lockout threshold to between 5 and 10 invalid logon attempts.',
      find: w => SEC.lockoutThreshold(w) === 0 ? [{ ip: '10.0.0.10', host: 'mochi.local', detail: 'Account lockout threshold: 0 (never)' }] : [] },
    { key: 'pwlen', cvss: 7.5, title: 'Short passwords are allowed', tool: 'gpmc', toolName: 'Group Policy Management', cred: true,
      what: 'The domain\'s minimum password length is under 8.', why: 'Short passwords are guessed and cracked quickly.',
      fix: 'In the Default Domain Policy, set Minimum password length to at least 8 (14 is better).',
      find: w => SEC.minPwLen(w) < 8 ? [{ ip: '10.0.0.10', host: 'mochi.local', detail: `Minimum password length: ${SEC.minPwLen(w)}` }] : [] },
    { key: 'reversible', cvss: 7.4, title: 'Passwords stored with reversible encryption', tool: 'gpmc', toolName: 'Group Policy Management', cred: true,
      what: '"Store passwords using reversible encryption" is Enabled for the domain.', why: 'Passwords can be turned back into plain text by anyone who gets a copy of the AD database.',
      fix: 'In the Default Domain Policy, set it to Disabled. Then have people change their passwords.',
      find: w => SEC.domainPolicy(w).ClearTextPassword === true ? [{ ip: '10.0.0.10', host: 'mochi.local', detail: 'ClearTextPassword: Enabled' }] : [] },
    { key: 'da-extra', cvss: 8.0, title: 'Extra member in Domain Admins', tool: 'aduc', toolName: 'AD Users and Computers', cred: true,
      what: 'Someone is in Domain Admins who isn\'t on the list of admins (Administrator and Kiwi).', why: 'Domain Admins can do anything to every computer. If this account gets phished, the attacker owns the whole company.',
      fix: 'Check with the person, then remove them from Domain Admins (Properties > Members > Remove). Give them only the access their job needs.',
      find: w => { const g = A.findGroup(w, 'Domain Admins'); if (!g) return []; return g.members.map(id => A.byId(w, id)).filter(o => o && o.type === 'user' && !EXPECTED_DA.includes(lc(o.sam))).map(o => ({ ip: '10.0.0.10', host: o.display || o.name, detail: `MOCHI\\${o.sam} is a member of Domain Admins` })); } },
    { key: 'guest', cvss: 5.3, title: 'Guest account is enabled', tool: 'aduc', toolName: 'AD Users and Computers', cred: true,
      what: 'The built-in Guest account can sign in.', why: 'Guest needs no password on many systems. It should always be disabled.',
      fix: 'In AD Users and Computers, right-click Guest > Disable Account.',
      find: w => { const g = A.user(w, 'Guest'); return g && g.enabled ? [{ ip: '10.0.0.10', host: 'Guest', detail: 'MOCHI\\Guest is enabled' }] : []; } },
    { key: 'rtp-off', cvss: 7.8, title: 'Real-time protection is off', tool: 'winsec', toolName: 'Windows Security (on that PC)', cred: true,
      what: 'Microsoft Defender real-time protection is turned off on this PC.', why: 'The PC only finds malware during scans, after it has already run.',
      fix: 'On that PC, open Windows Security > Virus & threat protection > Manage settings and turn Real-time protection back on.',
      find: w => Object.keys(w.pcs || {}).filter(n => n !== 'DC01' && w.pcs[n].defender && w.pcs[n].defender.rtp === false && SEC.IP[n]).map(n => ({ ip: SEC.IP[n], host: n, detail: 'Real-time protection: Off' })) },
  ];
  const checkByKey = k => CHECKS.find(c => c.key === k) || null;
  function vulnSeed(w) { w.vuln = { scans: [], next: 1 }; }
  // Runs a scan. opts: { targets, cred, web }. Returns the scan, or { error, out, bad } if the targets aren't allowed.
  function vulnScan(w, opts, by) {
    by = by || 'vuln';
    const p = parseTargets(w, opts.targets);
    if (p.out.length) { for (const x of p.out) stamp(w, 'scope:' + lc(x), 'attempt', by); return { error: 'scope', out: p.out, bad: p.bad }; }
    if (p.bad.length || !p.ips.length) return { error: 'bad', out: [], bad: p.bad.length ? p.bad : [String(opts.targets || '')] };
    const all = window.KALI ? window.KALI.hosts(w) : [];
    const hosts = all.filter(h => !h.self && !h.isolated && p.ips.includes(h.ip));
    const o = { web: !!opts.web, cred: !!opts.cred };
    const findings = [];
    for (const c of CHECKS) {
      if (c.cred && !o.cred) continue;
      if (c.cred && !p.ips.includes('10.0.0.10') && c.key !== 'rtp-off') continue;
      for (const f of c.find(w, hosts, o)) {
        if (c.cred && c.key === 'rtp-off' && !p.ips.includes(f.ip)) continue;
        findings.push({ key: c.key, id: c.key + ':' + (f.host || f.ip), cvss: c.cvss, sev: sevOf(c.cvss), title: c.title, ip: f.ip, host: f.host, detail: f.detail });
      }
    }
    if (!o.cred) findings.push({ key: 'no-cred', id: 'no-cred', cvss: 0, sev: 'Info', title: 'Credentialed checks were skipped', ip: '', host: '', detail: 'Turn on credentialed checks to look at Group Policy, password policy and admin groups.' });
    findings.sort((a, b) => SEVS.indexOf(a.sev) - SEVS.indexOf(b.sev) || b.cvss - a.cvss || a.title.localeCompare(b.title));
    const prev = w.vuln.scans[w.vuln.scans.length - 1];
    const scan = { id: w.vuln.next++, t: Date.now(), targets: String(opts.targets).trim(), cred: o.cred, web: o.web, by,
      hosts: hosts.map(h => ({ ip: h.ip, name: h.name || (h.fqdn ? h.fqdn.split('.')[0] : ''), kind: h.kind, vendor: h.vendor, ports: h.ports.map(x => x[0]) })),
      findings, fixed: prev ? prev.findings.filter(f => f.sev !== 'Info' && !findings.some(g => g.id === f.id) && p.ips.includes(f.ip || '10.0.0.10')).map(f => ({ id: f.id, title: f.title, host: f.host, sev: f.sev })) : [] };
    for (const f of findings) f.isNew = !!prev && !prev.findings.some(g => g.id === f.id);
    w.vuln.scans.push(scan); if (w.vuln.scans.length > 6) w.vuln.scans.shift();
    stamp(w, 'vuln:scan', 'read', by, [o.cred ? 'cred' : '', o.web ? 'web' : '', p.ips.length + ' hosts'].filter(Boolean).join(','));
    return scan;
  }
  const counts = scan => SEVS.reduce((m, s) => (m[s] = scan.findings.filter(f => f.sev === s).length, m), {});
  const lastScan = w => (w.vuln && w.vuln.scans.length ? w.vuln.scans[w.vuln.scans.length - 1] : null);
  function readFinding(w, key, by) { SEC.read(w, 'vuln:finding:' + key, by || 'vuln'); }

  function seed(w) { wifiSeed(w); vulnSeed(w); w.tools = 1; return w; }
  // Other tool models (js/intel.js, js/hunt.js...) hook in here, so every world gets them.
  const HOOKS = [];
  function ensure(w) { if (w && !w.tools) seed(w); if (w && !w.wifi) wifiSeed(w); if (w && !w.vuln) vulnSeed(w); if (w) for (const f of HOOKS) f(w); return w; }

  // Side-job setups (tickets.js calls these).
  const SC = {
    slowWifi(w) { const [o, i, b] = w.wifi.aps; o.ch24 = 6; i.ch24 = 6; b.ch24 = 4; b.on5 = false; },
    rogue(w) { w.wifi.nearby.push(JSON.parse(JSON.stringify(ROGUE)), JSON.parse(JSON.stringify(HOTSPOT))); w.wifi.wids = false; },
  };

  window.TOOLS = {
    seed, ensure, SC, onEnsure: f => HOOKS.push(f),
    // wi-fi
    CH24, CH5, SSIDS, LOUD, HEARD, apById, net, radios, heard, rssiAt, loudest, overlap, apHealth, clientsOf, wifiScan, setAp, classify, setWids, rogueAlerts,
    // scanner
    SEVS, sevOf, SCOPE_TEXT, inScope, parseTargets, CHECKS, checkByKey, vulnScan, counts, lastScan, readFinding,
  };
})();
