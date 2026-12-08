// kali.js: the Kali Linux virtual machine that runs on DC01 (Hyper-V). Kiwi sets it up in chapter 10.
// Its files live in the world (w.kali), so saving, checkpoints and the grader just work.
// It sees the Mochi Co. office network (10.0.0.0/24) the way the rest of the game builds it: DC01's open ports
// come from its real firewall rules, isolated devices stop answering, Group Policy can switch Remote Desktop off.
// All output is make-believe for a training game, and Kiwi's scope.txt is built in: the network tools refuse
// anything outside the office network.
// No DOM in this file (the grader tests run it in Node). js/apps/kali.js draws the terminal.
(function () {
  'use strict';
  const A = window.AD, SEC = window.SEC;
  const HOME = '/home/kali', ME = '10.0.0.50', GW = '10.0.0.1', DNS = '10.0.0.10', NET = '10.0.0.0/24';
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const BOOT = Date.now() - 2 * DAY - 3 * HOUR - 41 * MIN;
  function rng(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647) / 2147483647; }

  // ---------------- text, SHA-256 and base64 (no browser APIs, so Node can run it too) ----------------
  function utf8(s) {
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function fromUtf8(b) {
    let s = '', i = 0;
    while (i < b.length) {
      const c = b[i++];
      if (c < 0x80) s += String.fromCharCode(c);
      else if (c < 0xe0) s += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
      else if (c < 0xf0) { const x = ((c & 15) << 12) | ((b[i++] & 63) << 6); s += String.fromCharCode(x | (b[i++] & 63)); }
      else { const x = ((c & 7) << 18) | ((b[i++] & 63) << 12); const y = x | ((b[i++] & 63) << 6); s += String.fromCodePoint(y | (b[i++] & 63)); }
    }
    return s;
  }
  const K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256(str) {
    const b = utf8(String(str)), bits = b.length * 8;
    b.push(0x80); while (b.length % 64 !== 56) b.push(0);
    for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (bits >>> (i * 8)) & 255);
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], W = new Array(64);
    const r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < b.length; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ (W[i - 15] >>> 3), s1 = r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let [a, bb, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + W[i]) | 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function b64enc(s) {
    const b = utf8(String(s)); let o = '';
    for (let i = 0; i < b.length; i += 3) {
      const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
      o += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
    }
    return o;
  }
  function b64dec(s) {
    const raw = String(s).replace(/\s+/g, '');
    if (/[^A-Za-z0-9+/=]/.test(raw)) return null;
    const t = raw.replace(/=+$/, ''), b = [];
    for (let i = 0; i < t.length; i += 4) {
      const v = k => (t[i + k] === undefined ? 0 : B64.indexOf(t[i + k]));
      const n = (v(0) << 18) | (v(1) << 12) | (v(2) << 6) | v(3);
      if (t[i + 1] !== undefined) b.push((n >> 16) & 255);
      if (t[i + 2] !== undefined) b.push((n >> 8) & 255);
      if (t[i + 3] !== undefined) b.push(n & 255);
    }
    return fromUtf8(b);
  }

  // ---------------- files ----------------
  // w.kali.fs = { path: node }. A node is a folder { d: 1, t } or a file { c: text, t, x: runnable }.
  // Pretend binaries carry bin: { type, size, h (sha256), strs (what `strings` finds) }. pcap names a capture for tcpdump.
  // The system folders (/etc, /usr...) are the same on every VM, so they live in SYS instead of the save.
  const DIR = { d: 1, t: BOOT };
  const sysFile = (c, o) => Object.assign({ c, t: BOOT, sys: 1 }, o || {});
  // The SSH server's config, as Debian and Kali ship it (shortened). Lines starting with # are notes: the default applies.
  const SSHD_DEFAULT = ['# This is the sshd server system-wide configuration file.  See', '# sshd_config(5) for more information.', '',
    '# The strategy used for options in the default sshd_config shipped with', '# OpenSSH is to specify options with their default value where', '# possible, but leave them commented.  Uncommented options override the', '# default value.', '',
    'Include /etc/ssh/sshd_config.d/*.conf', '', '#Port 22', '#AddressFamily any', '#ListenAddress 0.0.0.0', '#ListenAddress ::', '', '# Authentication:', '', '#LoginGraceTime 2m', '#PermitRootLogin prohibit-password', '#StrictModes yes', '#MaxAuthTries 6', '#MaxSessions 10', '',
    '#PubkeyAuthentication yes', '', '# Expect .ssh/authorized_keys2 to be disregarded by default in future.', '#AuthorizedKeysFile\t.ssh/authorized_keys .ssh/authorized_keys2', '',
    '# To disable tunneled clear text passwords, change to no here!', '#PasswordAuthentication yes', '#PermitEmptyPasswords no', '', 'KbdInteractiveAuthentication no', '', 'UsePAM yes', '', 'X11Forwarding yes', 'PrintMotd no', '',
    '# Allow client to pass locale environment variables', 'AcceptEnv LANG LC_*', '', '# override default of no subsystems', 'Subsystem\tsftp\t/usr/lib/openssh/sftp-server'].join('\n') + '\n';
  // Made-up keys for the training VM (the base64 decodes to a note from Kiwi, not a real key).
  const KEY_B64 = s => 'AAAAC3NzaC1lZDI1NTE5AAAAI' + b64enc(s).replace(/=+$/, '').slice(0, 43);
  const KIWI_KEY = `ssh-ed25519 ${KEY_B64('Kiwi on DC01: hoo! training key, not real')} kiwi@dc01`;
  const ZIGGY_KEY = `ssh-ed25519 ${KEY_B64('copied over from laptop-04 by ziggy, oops')} ziggy@laptop-04`;
  const MY_KEY = `ssh-ed25519 ${KEY_B64('the kali VM own key for the training game')} kali@kali`;
  const PRIV_KEY = ['-----BEGIN OPENSSH PRIVATE KEY-----', ...(b64enc('openssh-key-v1 (Kiwi: this is a pretend private key for the training VM. A real one is the password to your account, so keep it secret, keep it safe. Hoo!)').match(/.{1,70}/g)), '-----END OPENSSH PRIVATE KEY-----'].join('\n') + '\n';
  const SYS = {
    '/': DIR, '/bin': DIR, '/boot': DIR, '/dev': DIR, '/etc': DIR, '/home': DIR, '/opt': DIR, '/proc': DIR, '/root': { d: 1, t: BOOT, lock: 1 }, '/tmp': DIR,
    '/usr': DIR, '/usr/bin': DIR, '/usr/lib': DIR, '/usr/sbin': DIR, '/usr/share': DIR, '/var': DIR, '/var/cache': DIR, '/var/lib': DIR, '/var/log': DIR, '/dev/null': { c: '', t: BOOT, sys: 1, nul: 1 },
    '/etc/hostname': sysFile('kali\n'),
    '/etc/hosts': sysFile('127.0.0.1\tlocalhost\n127.0.1.1\tkali\n10.0.0.10\tdc01.mochi.local dc01\n\n# The following lines are desirable for IPv6 capable hosts\n::1     localhost ip6-localhost ip6-loopback\nff02::1 ip6-allnodes\nff02::2 ip6-allrouters\n'),
    '/etc/os-release': sysFile('PRETTY_NAME="Kali GNU/Linux Rolling"\nNAME="Kali GNU/Linux"\nVERSION_ID="2026.4"\nVERSION="2026.4"\nVERSION_CODENAME=kali-rolling\nID=kali\nID_LIKE=debian\nHOME_URL="https://www.kali.org/"\nSUPPORT_URL="https://forums.kali.org/"\nBUG_REPORT_URL="https://bugs.kali.org/"\n'),
    '/etc/resolv.conf': sysFile('# Generated by NetworkManager\nsearch mochi.local\nnameserver 10.0.0.10\n'),
    '/etc/motd': sysFile('\nThe programs included with the Kali GNU/Linux system are free software.\nKali GNU/Linux comes with ABSOLUTELY NO WARRANTY, to the extent permitted by applicable law.\n'),
    '/etc/passwd': sysFile('root:x:0:0:root:/root:/usr/bin/zsh\ndaemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin\nbin:x:2:2:bin:/bin:/usr/sbin/nologin\nsys:x:3:3:sys:/dev:/usr/sbin/nologin\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nnobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin\nsystemd-network:x:998:998:systemd Network Management:/:/usr/sbin/nologin\nmessagebus:x:100:102::/nonexistent:/usr/sbin/nologin\ntcpdump:x:104:110::/nonexistent:/usr/sbin/nologin\nsshd:x:105:65534::/run/sshd:/usr/sbin/nologin\npostgres:x:120:126:PostgreSQL administrator,,,:/var/lib/postgresql:/bin/bash\nkali:x:1000:1000:Kali,,,:/home/kali:/usr/bin/zsh\n'),
    '/etc/group': sysFile('root:x:0:\nadm:x:4:kali\ncdrom:x:24:kali\nsudo:x:27:kali\naudio:x:29:kali\nvideo:x:44:kali\nplugdev:x:46:kali\nusers:x:100:kali\ncrontab:x:105:\nnetdev:x:106:kali\ntcpdump:x:110:\nwireshark:x:140:kali\nsystemd-journal:x:999:\nkali:x:1000:\n'),
    '/etc/crontab': sysFile('# /etc/crontab: system-wide crontab\n# Unlike any other crontab you don\'t have to run the `crontab\'\n# command to install the new version when you edit this file\n# and files in /etc/cron.d. These files also have username fields,\n# that none of the other crontabs do.\n\nSHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n\n# Example of job definition:\n# .---------------- minute (0 - 59)\n# |  .------------- hour (0 - 23)\n# |  |  .---------- day of month (1 - 31)\n# |  |  |  .------- month (1 - 12) OR jan,feb,mar,apr ...\n# |  |  |  |  .---- day of week (0 - 6) (Sunday=0 or 7) OR sun,mon,tue,wed,thu,fri,sat\n# |  |  |  |  |\n# *  *  *  *  * user-name command to be executed\n17 *\t* * *\troot\tcd / && run-parts --report /etc/cron.hourly\n25 6\t* * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.daily; }\n47 6\t* * 7\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.weekly; }\n52 6\t1 * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.monthly; }\n#\n'),
    '/etc/cron.d': DIR, '/etc/cron.daily': DIR, '/etc/cron.hourly': DIR,
    '/etc/ssh': DIR, '/etc/ssh/sshd_config.d': DIR, '/etc/ssh/sshd_config': sysFile(SSHD_DEFAULT),
    '/etc/ssh/ssh_host_ed25519_key': sysFile(PRIV_KEY, { m: 0o600 }), '/etc/ssh/ssh_host_ed25519_key.pub': sysFile(`ssh-ed25519 ${KEY_B64('the kali VM host key, training only')} root@kali\n`),
    '/var/spool': DIR, '/var/spool/cron': DIR, '/var/spool/cron/crontabs': { d: 1, t: BOOT, g: 'crontab', m: 0o1730 },
    '/var/log/apt': DIR, '/var/log/journal': { d: 1, t: BOOT, g: 'systemd-journal', m: 0o2755 },
    '/var/log/journal/system.journal': { bin: { type: 'Journal file, online', size: 67108864, h: sha256('kali system journal'), strs: ['LPKSHHRH', 'systemd', 'sshd', 'CRON'] }, t: BOOT, g: 'systemd-journal', m: 0o640 },
    '/var/log/auth.log': { gen: 'authlog', t: BOOT, sys: 1, g: 'adm', m: 0o640 },
    '/var/log/syslog': { gen: 'syslog', t: BOOT, sys: 1, g: 'adm', m: 0o640 },
    '/var/log/kern.log': sysFile('2026-12-04T09:12:41.118204+00:00 kali kernel: Linux version 6.16.8+kali-amd64 (devel@kali.org) (x86_64-linux-gnu-gcc-14 (Debian 14.2.0-19) 14.2.0, GNU ld (GNU Binutils for Debian) 2.44) #1 SMP PREEMPT_DYNAMIC Kali 6.16.8-1kali1\n2026-12-04T09:12:41.118221+00:00 kali kernel: Hypervisor detected: Microsoft Hyper-V\n2026-12-04T09:12:41.401877+00:00 kali kernel: hv_netvsc 00155d0a-0050 eth0: VF slot 1 added\n2026-12-04T09:12:42.009113+00:00 kali kernel: EXT4-fs (sda1): mounted filesystem with ordered data mode. Quota mode: none.\n', { g: 'adm', m: 0o640 }),
    '/var/log/dpkg.log': sysFile('2026-11-30 14:02:11 startup archives unpack\n2026-11-30 14:02:12 upgrade openssh-server:amd64 1:10.0p1-5 1:10.0p1-7\n2026-11-30 14:02:12 status half-configured openssh-server:amd64 1:10.0p1-7\n2026-11-30 14:02:13 status installed openssh-server:amd64 1:10.0p1-7\n2026-11-30 14:02:15 upgrade tcpdump:amd64 4.99.5-2 4.99.5-3\n2026-11-30 14:02:15 status installed tcpdump:amd64 4.99.5-3\n'),
    '/var/log/boot.log': sysFile('[  OK  ] Started cron.service - Regular background program processing daemon.\n[  OK  ] Started rsyslog.service - System Logging Service.\n[  OK  ] Started NetworkManager.service - Network Manager.\n[  OK  ] Reached target multi-user.target - Multi-User System.\n', { m: 0o600 }),
    '/var/log/apt/history.log': sysFile('\nStart-Date: 2026-11-30  14:01:58\nCommandline: apt full-upgrade -y\nRequested-By: kali (1000)\nUpgrade: openssh-server:amd64 (1:10.0p1-5, 1:10.0p1-7), tcpdump:amd64 (4.99.5-2, 4.99.5-3)\nEnd-Date: 2026-11-30  14:02:16\n'),
    '/var/log/wtmp': { bin: { type: 'data', size: 28416, h: sha256('kali wtmp'), strs: ['kali', 'tty1', 'pts/0', 'reboot'] }, t: BOOT, g: 'utmp', m: 0o664 },
  };
  function norm(p) { const out = []; for (const part of String(p).split('/')) { if (!part || part === '.') continue; if (part === '..') out.pop(); else out.push(part); } return '/' + out.join('/'); }
  const parentOf = p => (p === '/' ? '/' : norm(p + '/..'));
  const baseOf = p => (p === '/' ? '/' : p.slice(p.lastIndexOf('/') + 1));
  const tilde = p => (p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p);
  function resolve(cwd, p) { p = String(p); if (p === '~' || p.startsWith('~/')) p = HOME + p.slice(1); return norm(p.startsWith('/') ? p : cwd + '/' + p); }
  // A deleted system file leaves a { gone: 1 } marker in w.kali.fs, because SYS itself never changes.
  const nodeAt = (w, p) => { const n = w.kali.fs[p]; if (n) return n.gone ? null : n; return SYS[p] || null; };
  const isDir = n => !!(n && n.d);
  const inHome = p => p === HOME || p.startsWith(HOME + '/');
  const writable = p => inHome(p) || p.startsWith('/tmp/');

  // ---------------- owners and permissions ----------------
  // A node may carry o (owner), g (group) and m (mode, like 0o644). Without them: home and /tmp files belong to kali, the rest to root.
  const ownerOf = (p, n) => (n && n.o) || (writable(p) ? 'kali' : 'root');
  const groupOf = (p, n) => (n && n.g) || ownerOf(p, n);
  function modeOf(p, n) {
    if (n && n.m != null) return n.m;
    if (n && n.d) return p === '/tmp' ? 0o1777 : p === '/root' ? 0o700 : 0o755;
    if (n && n.nul) return 0o666;
    return n && n.x ? 0o755 : 0o644;
  }
  const KALI_GROUPS = ['kali', 'adm', 'dialout', 'cdrom', 'sudo', 'audio', 'video', 'plugdev', 'users', 'netdev', 'wireshark'];
  // What a user may do with a file: 4 read, 2 write, 1 run. Root may do anything.
  function bitsFor(user, p, n) { const m = modeOf(p, n); if (user === 'root') return 7; if (ownerOf(p, n) === user) return (m >> 6) & 7; if (KALI_GROUPS.includes(groupOf(p, n))) return (m >> 3) & 7; return m & 7; }
  function permStr(p, n) {
    const m = modeOf(p, n), type = n.d ? 'd' : n.nul ? 'c' : '-';
    const tri = (b, special, ch) => (b & 4 ? 'r' : '-') + (b & 2 ? 'w' : '-') + (special ? (b & 1 ? ch : ch.toUpperCase()) : (b & 1 ? 'x' : '-'));
    return type + tri((m >> 6) & 7, m & 0o4000, 's') + tri((m >> 3) & 7, m & 0o2000, 's') + tri(m & 7, m & 0o1000, 't');
  }
  const octal = m => (m & 0o7000 ? m.toString(8).padStart(4, '0') : '0' + (m & 0o777).toString(8).padStart(3, '0'));
  const canRead = (sh, w, p, n) => sh.root || !!(bitsFor('kali', p, n) & 4);
  // May this shell change or create the file at p? kali: its home and /tmp (if the file lets it). Root: anywhere but the kernel's folders.
  function canW(sh, w, p) {
    if (p === '/dev/null') return true;
    if (/^\/(proc|sys|dev)(\/|$)/.test(p) || p === '/') return false;
    if (sh.root) return true;
    if (!writable(p)) return false;
    const n = nodeAt(w, p);
    return !(n && !n.d && !(bitsFor('kali', p, n) & 2));
  }
  // Files root makes in a home folder still belong to root.
  const mine = (sh, p) => (sh.root && writable(p) ? { o: 'root', g: 'root' } : {});
  function kids(w, dir) {
    const pre = dir === '/' ? '/' : dir + '/', set = new Set();
    for (const src of [SYS, w.kali.fs]) for (const k of Object.keys(src)) if (k !== dir && k.startsWith(pre) && !k.slice(pre.length).includes('/') && nodeAt(w, k)) set.add(k);
    const key = s => baseOf(s).replace(/^\.+/, '').toLowerCase();
    return [...set].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a < b ? -1 : 1);
  }
  const GEN = {};
  function textOf(w, n) { if (!n || n.d) return null; if (n.bin) return null; if (n.gen) return GEN[n.gen] ? GEN[n.gen](w) : ''; return n.c || ''; }
  function linesOf(w, n) { const t = textOf(w, n); if (t == null) return null; if (t === '') return []; return t.replace(/\n$/, '').split('\n'); }
  function sizeOf(w, n) { if (n.d) return 4096; if (n.bin) return n.bin.size; return utf8(textOf(w, n) || '').length; }
  const hashOf = (w, n) => (n.bin ? n.bin.h : sha256(textOf(w, n) || ''));
  const stamp = (w, id, op, by, d) => SEC.stamp(w, id, op, by || 'kali', d);
  function mkdirs(w, p, by) { const parts = norm(p).split('/').filter(Boolean); let cur = ''; for (const part of parts) { cur += '/' + part; if (!nodeAt(w, cur)) { w.kali.fs[cur] = { d: 1, t: Date.now() }; if (by) stamp(w, 'kali:file:' + cur, 'create', by); } } }
  function putFile(w, p, node, by, op) {
    mkdirs(w, parentOf(p));
    const prev = nodeAt(w, p), keep = {};
    // Writing into a file that's already there keeps its owner and permissions, like Linux does.
    if (prev) for (const k of ['o', 'g', 'm']) if (prev[k] != null) keep[k] = prev[k];
    w.kali.fs[p] = Object.assign({ t: Date.now() }, keep, node);
    stamp(w, 'kali:file:' + p, op || (prev ? 'write' : 'create'), by);
  }
  // Every path at or under p that exists (from SYS or the save).
  const treeOf = (w, p) => { const pre = p === '/' ? '/' : p + '/', out = new Set(); for (const src of [SYS, w.kali.fs]) for (const k of Object.keys(src)) if ((k === p || k.startsWith(pre)) && nodeAt(w, k)) out.add(k); return [...out]; };
  function delPath(w, p, by) { let n = 0; for (const k of treeOf(w, p)) { if (SYS[k]) w.kali.fs[k] = { gone: 1, t: Date.now() }; else delete w.kali.fs[k]; n++; } if (n) stamp(w, 'kali:file:' + p, 'delete', by); return n; }
  const story = w => { w.log = w.log.filter(e => e.by !== 'story'); };

  // ---------------- the office network, as the Kali VM sees it ----------------
  function ipNum(s) { const m = String(s).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; }
  const numIp = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const inNet = ip => { const n = ipNum(ip); return n != null && (n >>> 8) === (ipNum('10.0.0.0') >>> 8); };
  // TCP services DC01 can run, by port. Whether nmap sees them depends on DC01's firewall.
  const SVC = {
    21: ['ftp', 'Microsoft ftpd'], 23: ['telnet', 'Microsoft Windows telnetd'], 53: ['domain', 'Simple DNS Plus'], 88: ['kerberos-sec', 'Microsoft Windows Kerberos'], 135: ['msrpc', 'Microsoft Windows RPC'],
    389: ['ldap', 'Microsoft Windows Active Directory LDAP (Domain: mochi.local, Site: Default-First-Site-Name)'], 445: ['microsoft-ds?', ''], 464: ['kpasswd5?', ''],
    636: ['ldapssl?', ''], 3268: ['ldap', 'Microsoft Windows Active Directory LDAP (Domain: mochi.local, Site: Default-First-Site-Name)'], 3269: ['globalcatLDAPssl?', ''],
    3389: ['ms-wbt-server', 'Microsoft Terminal Services'], 5985: ['http', 'Microsoft HTTPAPI httpd 2.0 (SSDP/UPnP)'], 8443: ['https-alt', 'Mochi PosSync 3.2'],
    9389: ['mc-nmf', '.NET Message Framing'], 49664: ['msrpc', 'Microsoft Windows RPC'], 49667: ['msrpc', 'Microsoft Windows RPC'],
  };
  function portsOfRule(r) {
    if (r.localPort === 'RPC Endpoint Mapper') return [135];
    if (r.localPort === 'RPC Dynamic Ports') return [49664, 49667];
    if (!r.localPort || r.localPort === 'Any') return [];
    const out = [];
    for (const part of String(r.localPort).split(',').map(s => s.trim())) {
      const m = part.match(/^(\d+)(?:-(\d+))?$/); if (!m) continue;
      const a = +m[1], z = m[2] ? +m[2] : a;
      for (const p of Object.keys(SVC).map(Number)) if (p >= a && p <= z) out.push(p);
    }
    return out;
  }
  function dcPorts(w, from) {
    const open = new Set();
    for (const r of w.fw.rules) {
      if (!r.enabled || r.dir !== 'in' || r.action !== 'Allow' || !(r.protocol === 'TCP' || r.protocol === 'Any')) continue;
      if (!SEC.addrCovers(r.remoteAddr, from)) continue;
      for (const p of portsOfRule(r)) if ((p !== 21 || w.kali.net.ftp) && !SEC.fwBlocks(w, from, 'in', p)) open.add(p);
    }
    return [...open].sort((a, b) => a - b).map(p => [p].concat(SVC[p]));
  }
  const rdpDenied = (w, o) => { const e = SEC.effective(w, o.parent).AllowRDP; return !!(e && e.value && e.value.state === 'Disabled'); };
  const macFor = (name, lap) => { const h = sha256(name).toUpperCase(); return (lap ? '8C:16:45:' : 'B0:83:FE:') + h.slice(0, 2) + ':' + h.slice(2, 4) + ':' + h.slice(4, 6); };
  function hosts(w) {
    const k = w.kali, out = [];
    const add = h => out.push(Object.assign({ os: 'linux', ttl: 64, ports: [], mac: '', vendor: '', fqdn: '' }, h));
    add({ ip: GW, fqdn: 'gateway.mochi.local', kind: 'router', mac: '9C:05:D6:1A:2B:01', vendor: 'Sprinkle Networks', ports: [[53, 'domain', 'dnsmasq 2.90'], [80, 'http', 'lighttpd 1.4.76'], [443, 'ssl/http', 'lighttpd 1.4.76']] });
    for (const o of w.objects.filter(o => o.type === 'computer' && SEC.IP[o.name])) {
      if (!o.enabled) continue; // a disabled computer is off the network (LAPTOP-07 is on a bus somewhere)
      const d = SEC.device(w, o.name), dc = o.name === 'DC01', lap = /^LAPTOP/.test(o.name);
      let ports = [];
      if (dc) ports = dcPorts(w, ME);
      else {
        if ((k.net.rdp || []).includes(o.name) && !rdpDenied(w, o)) ports.push([3389, 'ms-wbt-server', 'Microsoft Terminal Services']);
        if (o.name === 'IT-PC-01' && k.net.testweb) ports.push([8080, 'http', 'SimpleHTTPServer 0.6 (Python 3.12.3)']);
      }
      add({ ip: SEC.IP[o.name], fqdn: lc(o.name) + '.mochi.local', name: o.name, comp: o, os: 'win', ttl: 128, isolated: !!(d && d.isolated), kind: dc ? 'dc' : lap ? 'laptop' : 'desktop',
        mac: dc ? '00:15:5D:0A:00:10' : macFor(o.name, lap), vendor: dc ? 'Microsoft' : lap ? 'Lenovo' : 'Dell', ports });
    }
    add({ ip: ME, fqdn: 'kali.mochi.local', self: true, kind: 'kali' });
    add({ ip: '10.0.0.60', fqdn: 'printer01.mochi.local', kind: 'printer', mac: '3C:2A:F4:60:00:60', vendor: 'InkPaw Printing', ports: [[80, 'http', 'InkPaw embedded httpd 3.1'], [443, 'ssl/http', 'InkPaw embedded httpd 3.1'], [631, 'ipp', 'CUPS 2.4'], [9100, 'jetdirect?', '']] });
    if (k.net.cam) add({ ip: '10.0.0.77', kind: 'cam', mac: 'A4:CF:12:77:BE:EF', vendor: 'MeowCam Technology', ports: [[80, 'http', 'MeowCam httpd 1.2'], [554, 'rtsp', 'MeowCam rtspd 1.2']] });
    return out.sort((a, b) => ipNum(a.ip) - ipNum(b.ip));
  }
  const hostAt = (w, ip) => hosts(w).find(h => h.ip === ip) || null;
  const answers = h => !!h && !h.isolated;
  // Names on the internet (DC01 forwards DNS, so lookups work even though this VM has no internet route).
  const EXT = {
    'menumaker.example': '198.51.100.60', 'www.menumaker.example': '198.51.100.60', 'menumaker-free.example': '203.0.113.45', 'download.menumaker-free.example': '203.0.113.45',
    'cloud.meowcam.example': '198.51.100.230', 'sugarsupply.example': '198.51.100.201', 'www.sugarsupply.example': '198.51.100.201', 'orders.sugarsupply.example': '198.51.100.201',
    'update.crumble-cdn.example': '192.0.2.151', 'crumble-cdn.example': '192.0.2.151', 'sweet-cookie-wholesale.example': '198.51.100.155', 'mochi-local.com': '203.0.113.9',
    'mochi-pos.example': '198.51.100.40', 'videos.example': '198.51.100.88', 'www.videos.example': '198.51.100.88', 'kali.org': '198.51.100.7', 'www.kali.org': '198.51.100.7',
  };
  const WHOIS = {
    'menumaker.example': ['Pastry Pixel Software', 'Mochi-Friendly Registrar Inc.', 8 * 365], 'menumaker-free.example': ['REDACTED FOR PRIVACY', 'Totally Legit Names Ltd.', 9],
    'crumble-cdn.example': ['REDACTED FOR PRIVACY', 'Totally Legit Names Ltd.', 3], 'meowcam.example': ['MeowCam Technology', 'Mochi-Friendly Registrar Inc.', 4 * 365],
    'sugarsupply.example': ['Sugar Supply Co.', 'Mochi-Friendly Registrar Inc.', 12 * 365], 'sweet-cookie-wholesale.example': ['REDACTED FOR PRIVACY', 'Totally Legit Names Ltd.', 5],
    'mochi-local.com': ['REDACTED FOR PRIVACY', 'Totally Legit Names Ltd.', 21], 'mochi.local': null,
  };
  function dnsA(w, name) {
    const n = lc(name).replace(/\.$/, '');
    if (!n) return null;
    if (ipNum(n) != null) return n;
    if (n === 'localhost') return '127.0.0.1';
    if (n === 'mochi.local') return DNS;
    const z = window.DNS && w.dns ? window.DNS.kaliA(w, n) : null; // DC01's DNS Server (js/dns.js): its own records, block list and conditional forwarders
    if (z && z.over) return z.ip;
    for (const h of hosts(w)) { if (!h.fqdn) continue; if (h.fqdn === n || h.fqdn.split('.')[0] === n) return h.ip; }
    if (n === 'printer-01' || n === 'printer-01.mochi.local') return '10.0.0.60';
    if (z && z.ip) return z.ip;
    return EXT[n] || null;
  }
  function dnsPTR(w, ip) {
    const h = hosts(w).find(x => x.ip === ip && x.fqdn); if (h) return h.fqdn;
    const z = window.DNS && w.dns ? window.DNS.kaliPTR(w, ip) : null; if (z) return z;
    const e = Object.keys(EXT).find(k => EXT[k] === ip); return e || null;
  }
  // Turns "10.0.0.0/24", "10.0.0.31-38", "dc01" into addresses. Returns { ips, bad } (bad = the spec it couldn't read).
  function expand(w, spec) {
    let m;
    if ((m = spec.match(/^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/))) {
      const b = ipNum(m[1]), k = +m[2]; if (b == null || k > 32) return { bad: spec };
      if (k < 16) return { bad: spec, big: true };
      const mask = k === 0 ? 0 : (~0 << (32 - k)) >>> 0, start = (b & mask) >>> 0, n = 2 ** (32 - k), ips = [];
      for (let i = 0; i < n; i++) ips.push(numIp(start + i));
      return { ips };
    }
    if ((m = spec.match(/^(\d+\.\d+\.\d+\.)(\d{1,3})-(\d{1,3})$/))) {
      const a = +m[2], z = +m[3]; if (a > 255 || z > 255 || z < a) return { bad: spec };
      const ips = []; for (let i = a; i <= z; i++) ips.push(m[1] + i); return { ips };
    }
    const ip = dnsA(w, spec);
    return ip ? { ips: [ip], name: ipNum(spec) == null ? lc(spec) : '' } : { bad: spec, unknown: true };
  }

  // ---------------- web pages on the office network (for curl) ----------------
  function webPage(w, ip, port, path) {
    const h = hostAt(w, ip);
    if (!h || !answers(h) || !h.ports.some(p => p[0] === port)) return null;
    if (h.kind === 'cam' && port === 80) return { type: 'text/html', server: 'MeowCam httpd 1.2', body: ['<!DOCTYPE html>', '<html><head><title>MeowCam Mini</title></head>', '<body>', '<h1>MeowCam Mini  =^.^=</h1>',
      '<p>Camera name: <b>SNACK WATCH</b></p>', '<p>Location: break room, top of the fridge</p>', '<p>Live view: ON (pointing at the snack shelf)</p>',
      '<p>Cloud upload: ON, streaming 24/7 to cloud.meowcam.example</p>', '<p>Owner account: noodle.d@freemail.example</p>', '<p>Firmware: 1.2 (2021). An update is available!</p>', '</body></html>'] };
    if (h.kind === 'printer' && (port === 80 || port === 443)) return { type: 'text/html', server: 'InkPaw embedded httpd 3.1', body: ['<!DOCTYPE html>', '<html><head><title>InkPaw OfficeJet 9000</title></head>', '<body>',
      '<h1>InkPaw OfficeJet 9000 (PRINTER-01)</h1>', '<p>Status: Ready</p>', '<p>Toner: 62%</p>', '<p>Tray 2: paper low</p>', '<p>Secure Print: ON</p>'].concat(w.kali.net.printerOpen ? ['<p class="warn">Admin password: NOT SET. Anyone can change these settings. <a href="/admin">Set one now</a></p>'] : [], ['</body></html>']) };
    if (h.name === 'IT-PC-01' && port === 8080) {
      const p = String(path || '/').replace(/\/+$/, '') || '/';
      const list = (title, items) => ({ type: 'text/html; charset=utf-8', server: 'SimpleHTTP/0.6 Python/3.12.3', body: ['<!DOCTYPE HTML>', `<html><head><title>Directory listing for ${title}</title></head>`, '<body>', `<h1>Directory listing for ${title}</h1>`, '<hr>', '<ul>'].concat(items.map(i => `<li><a href="${i}">${i}</a></li>`), ['</ul>', '<hr>', '</body></html>']) });
      if (p === '/') return list('/', ['backup/', 'menu-test/', 'index-old.html']);
      if (p === '/backup') return list('/backup/', ['old-passwords.xlsx', 'router-config.txt']);
      if (p === '/menu-test') return list('/menu-test/', ['spring-menu-draft.html']);
      if (/^\/backup\/./.test(p)) return { status: '403 Forbidden', type: 'text/plain', server: 'Kiwi\'s training VM', body: ['Kiwi blocked this download. Hoo!', 'A security tester never opens or uses passwords they find. Write down where it is, and report it right away.'] };
      return { status: '404 File not found', type: 'text/html', server: 'SimpleHTTP/0.6 Python/3.12.3', body: ['<p>Error code: 404</p>', '<p>Message: File not found.</p>'] };
    }
    if (h.kind === 'router' && (port === 80 || port === 443)) return { type: 'text/html', server: 'lighttpd/1.4.76', body: ['<!DOCTYPE html>', '<html><head><title>Sprinkle Router</title></head>', '<body>', '<h1>Sprinkle Router</h1>', '<p>Please sign in to manage this router.</p>', '</body></html>'] };
    if (h.kind === 'dc' && port === 5985) return { status: '404 Not Found', type: 'text/html; charset=us-ascii', server: 'Microsoft-HTTPAPI/2.0', body: ['<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01//EN">', '<HTML><HEAD><TITLE>Not Found</TITLE></HEAD>', '<BODY><h2>Not Found</h2></BODY></HTML>'] };
    if (h.kind === 'dc' && port === 21) return { ftp: true };
    return { empty: true };
  }

  // ---------------- packet captures (tcpdump -r) ----------------
  const PCAP = {
    // ~5 minutes of office traffic. LAPTOP-04 calls home to 203.0.113.200:8080 exactly once a minute (a beacon).
    office(w) {
      const base = (w.kali.net.pcapT) || (Date.now() - 50 * MIN), r = rng(9091), L = [];
      const add = (ms, src, sp, dst, dp, proto, len, info) => L.push({ t: base + ms, src, sp, dst, dp, proto, len, info });
      for (let i = 0; i < 6; i++) {
        const t = 12000 + i * 60000 + Math.floor(r() * 25), sp = 50110 + i * 7;
        add(t, '10.0.0.34', sp, '203.0.113.200', 8080, 'tcp', 212, 'Flags [P.], seq 1:213, ack 1, win 502');
        add(t + 38, '203.0.113.200', 8080, '10.0.0.34', sp, 'tcp', 48, 'Flags [P.], seq 1:49, ack 213, win 501');
      }
      let seq = 1;
      for (let i = 0; i < 62; i++) { const t = 1500 + i * 4700 + Math.floor(r() * 1800); add(t, '198.51.100.88', 443, '10.0.0.25', 51022, 'tcp', 1448, `Flags [.], seq ${seq}:${seq + 1448}, ack 1, win 501`); seq += 1448; }
      for (let i = 0; i < 12; i++) { const t = 4000 + i * 24000 + Math.floor(r() * 9000), pc = i % 2 ? '10.0.0.23' : '10.0.0.22', sp = 52000 + Math.floor(r() * 9000), n = 300 + Math.floor(r() * 900); add(t, pc, sp, '198.51.100.40', 443, 'tcp', n, 'Flags [P.], seq 1:' + (n + 1) + ', ack 1, win 1026'); add(t + 61, '198.51.100.40', 443, pc, sp, 'tcp', 92, 'Flags [P.], seq 1:93, ack ' + (n + 1) + ', win 501'); }
      const q = [['10.0.0.25', 'www.videos.example'], ['10.0.0.22', 'mochi-pos.example'], ['10.0.0.24', 'dc01.mochi.local'], ['10.0.0.31', 'outlook.mochi.local'], ['10.0.0.21', 'mochi-pos.example'], ['10.0.0.23', 'mochi-pos.example'], ['10.0.0.36', 'dc01.mochi.local'], ['10.0.0.25', 'fonts.videos.example']];
      for (let i = 0; i < 16; i++) { const [pc, name] = q[i % q.length], t = 2600 + i * 18500 + Math.floor(r() * 4000), id = 1000 + Math.floor(r() * 60000), sp = 49200 + Math.floor(r() * 15000); add(t, pc, sp, '10.0.0.10', 53, 'udp', 0, `${id}+ A? ${name}. (${name.length + 18})`); add(t + 3, '10.0.0.10', 53, pc, sp, 'udp', 0, `${id} 1/0/0 A ${dnsA(w, name) || '10.0.0.10'} (${name.length + 34})`); }
      for (let i = 0; i < 9; i++) { const t = 9000 + i * 31000 + Math.floor(r() * 5000), sp = 50500 + i; add(t, '10.0.0.24', sp, '10.0.0.10', 445, 'tcp', 180 + Math.floor(r() * 300), 'Flags [P.], seq 1:250, ack 1, win 1024'); add(t + 2, '10.0.0.10', 445, '10.0.0.24', sp, 'tcp', 120, 'Flags [P.], seq 1:121, ack 250, win 8212'); }
      return L.sort((a, b) => a.t - b.t);
    },
  };
  const PORTNAME = { 53: 'domain', 80: 'http', 443: 'https', 445: 'microsoft-ds', 8080: 'http-alt', 3389: 'ms-wbt-server', 8443: 'https-alt' };
  const two = n => String(n).padStart(2, '0');
  const tsOf = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds() * 1000 + (t % 7) * 131).padStart(6, '0')}`; };
  function pcapLine(w, p, numeric) {
    const nm = ip => (numeric ? ip : (dnsPTR(w, ip) || ip));
    const pt = port => (numeric ? port : (PORTNAME[port] || port));
    const head = `${tsOf(p.t)} IP ${nm(p.src)}.${pt(p.sp)} > ${nm(p.dst)}.${pt(p.dp)}:`;
    return p.proto === 'udp' ? `${head} ${p.info}` : `${head} ${p.info}, length ${p.len}`;
  }
  // tcpdump filters: host/src/dst <ip>, port/src port/dst port <n>, tcp, udp, joined by and/or, with not.
  function pcapFilter(w, words) {
    if (!words.length) return () => true;
    const toks = words.map(lc).flatMap(s => s.split(/\s+/)).filter(Boolean);
    let i = 0;
    const atom = () => {
      let neg = false;
      while (toks[i] === 'not' || toks[i] === '!') { neg = !neg; i++; }
      let dir = '';
      if (toks[i] === 'src' || toks[i] === 'dst') dir = toks[i++];
      const kind = toks[i++];
      let f;
      if (kind === 'host') { const v = dnsA(w, toks[i++]) || '?'; f = p => (dir === 'src' ? p.src === v : dir === 'dst' ? p.dst === v : p.src === v || p.dst === v); }
      else if (kind === 'port') { const v = Number(toks[i++]); f = p => (dir === 'src' ? p.sp === v : dir === 'dst' ? p.dp === v : p.sp === v || p.dp === v); }
      else if (kind === 'tcp' || kind === 'udp') f = p => p.proto === kind;
      else if (ipNum(kind) != null || dnsA(w, kind)) { const v = dnsA(w, kind); f = p => (dir === 'src' ? p.src === v : dir === 'dst' ? p.dst === v : p.src === v || p.dst === v); }
      else throw new Error(`syntax error in filter expression: ${words.join(' ')}`);
      return neg ? p => !f(p) : f;
    };
    let acc = atom();
    while (i < toks.length) {
      const op = toks[i++];
      const nxt = atom();
      const prev = acc;
      if (op === 'and' || op === '&&') acc = p => prev(p) && nxt(p);
      else if (op === 'or' || op === '||') acc = p => prev(p) || nxt(p);
      else throw new Error(`syntax error in filter expression: ${words.join(' ')}`);
    }
    return acc;
  }

  // ---------------- story: what each ticket puts on the VM ----------------
  const REAL_MM = sha256('MenuMaker 4.2 official build, signed by Pastry Pixel Software');
  const FAKE_MM = sha256('MenuMaker 4.2 FREE repack with extra popups');
  const CRUMBLE = sha256('crumble loader, recovered from FRONT-PC-01 Downloads');
  const FLAGS = { one: 'MOCHI{hidden_in_plain_sight}', two: 'MOCHI{grep_finds_the_crumbs}', three: 'MOCHI{base64_is_not_encryption}', four: 'MOCHI{strings_attached}' };
  const peText = 'PE32+ executable (GUI) x86-64, for MS Windows, 6 sections';
  function inventoryText(w) {
    const rows = ['ip,name,type,owner,approved', `${GW},gateway,Router,IT,yes`];
    const type = n => (n === 'DC01' ? 'Server' : /^LAPTOP/.test(n) ? 'Laptop' : 'Desktop');
    const owner = n => { const s = Object.keys(SEC.HOME_PC).find(k => SEC.HOME_PC[k] === n); const u = s && A.user(w, s); return n === 'DC01' ? 'IT' : u ? u.given || u.name : 'IT'; };
    for (const o of w.objects.filter(o => o.type === 'computer' && SEC.IP[o.name]).sort((a, b) => ipNum(SEC.IP[a.name]) - ipNum(SEC.IP[b.name]))) rows.push(`${SEC.IP[o.name]},${o.name},${type(o.name)},${owner(o.name)},yes`);
    rows.push(`${ME},kali,Virtual machine,IT,yes`, '10.0.0.60,PRINTER-01,Printer,Office,yes');
    return rows.join('\n') + '\n';
  }
  const SC = {
    // Chapter 10: Kiwi sets up the VM. Also: FRONT-PC-01 came back from the Crumble clean-up, freshly reinstalled.
    vmOn(w) {
      const k = ensure(w);
      if (!k.fs[HOME + '/welcome.txt']) {
        putFile(w, HOME + '/welcome.txt', { c: ['Hoo! Welcome to Kali Linux!', '', 'This is a virtual machine (VM): a whole computer running inside DC01.', 'Security teams use Kali because it comes with hundreds of tools for',
          'checking networks and computers. We only use a few, and only on OUR', 'network. Read scope.txt before you scan anything!', '', 'Your first jobs:', '  1. Find this VM\'s IP address:        ip a',
          '  2. Check that you can reach DC01:   ping -c 4 10.0.0.10', '  3. Make a folder for your cases:     mkdir cases', '  4. Bonus: I hid a snack in here. Files that start with a dot are hidden,',
          '     and a plain ls doesn\'t show them. Try:  ls -a', '', 'Hoo,', 'Kiwi'].join('\n') + '\n' }, 'story');
        putFile(w, HOME + '/scope.txt', { c: ['MOCHI CO. SECURITY TESTING SCOPE (rules of engagement)', 'Approved by: Marsha Mallow, CEO', 'Testers: the Mochi Co. IT team', '',
          'You MAY:', '  - Scan and check devices on the office network: 10.0.0.0/24', '  - Look at files the IT team gives you to check (hashes, logs, captures)', '',
          'You may NOT:', '  - Scan or test anything outside 10.0.0.0/24: other companies,', '    websites, the internet, a cafe\'s Wi-Fi...', '  - Try to break into accounts or guess passwords',
          '  - Change devices you don\'t look after', '', 'Why? Testing systems without the owner\'s written permission can be', 'against the law, even if you mean well. Ask first. Always.'].join('\n') + '\n' }, 'story');
        putFile(w, HOME + '/.kiwi-snack', { c: 'Hoo! You found it: one (1) matcha mochi.\nHidden files start with a dot. Lots of settings hide this way, like .zshrc.\n' }, 'story');
      }
      const d = SEC.device(w, 'FRONT-PC-01'); if (d) { d.isolated = false; d.risk = 'No known risks'; d.exposure = 'Low'; }
      story(w);
    },
    vmOff(w) { SC.vmOn(w); mkdirs(w, HOME + '/cases'); story(w); },
    sproutOn(w) {
      SC.vmOn(w);
      const D = HOME + '/Downloads/sprout';
      if (!w.kali.fs[D]) {
        putFile(w, D + '/README-from-Sprout.txt', { c: 'Hi IT!! I found MenuMaker in two places:\n  - the official site, menumaker.example\n  - a site with a FREE version, menumaker-free.example\nThey\'re the same program, right?? Which one can I install?\n- Sprout\n' }, 'story');
        putFile(w, D + '/MenuMaker-Setup.exe', { x: 1, bin: { type: peText, size: 48211968, h: REAL_MM, strs: ['!This program cannot be run in DOS mode.', '.text', '.rdata', '.data', '.rsrc', 'KERNEL32.dll', 'USER32.dll', 'MenuMaker Setup', 'Copyright (c) Pastry Pixel Software', 'https://menumaker.example/help', 'Installing MenuMaker 4.2...'] } }, 'story');
        putFile(w, D + '/MenuMaker-Setup-FREE.exe', { x: 1, bin: { type: peText, size: 48236544, h: FAKE_MM, strs: ['!This program cannot be run in DOS mode.', '.text', '.rdata', '.data', '.rsrc', 'KERNEL32.dll', 'USER32.dll', 'MenuMaker Setup', 'popupz.exe', 'https://download.menumaker-free.example/ads/next.php', 'Real-time protection', 'DisableRealtimeMonitoring'] } }, 'story');
        putFile(w, D + '/menumaker-official-sha256.txt', { c: `# SHA-256 checksum from the official download page, https://menumaker.example/download\n${REAL_MM}  MenuMaker-Setup.exe\n` }, 'story');
      }
      story(w);
    },
    sproutOff(w) {
      SC.sproutOn(w);
      delPath(w, HOME + '/Downloads/sprout/MenuMaker-Setup-FREE.exe', 'story');
      if (!SEC.isBlocked(w, 'menumaker-free.example')) w.portal.block.push({ value: 'menumaker-free.example', kind: 'domain', action: 'Block', added: Date.now(), by: 'Administrator', expires: 'Never', notes: 'Fake MenuMaker download site' });
      story(w);
    },
    camOn(w) {
      SC.vmOn(w);
      w.kali.net.cam = true;
      if (!w.kali.fs[HOME + '/inventory.csv']) putFile(w, HOME + '/inventory.csv', { c: inventoryText(w) }, 'story');
      story(w);
    },
    camOff(w) {
      SC.camOn(w);
      w.kali.net.cam = false;
      const f = w.kali.fs[HOME + '/inventory.csv'];
      if (!/10\.0\.0\.77/.test(f.c)) f.c += '10.0.0.77,MeowCam (SNACK WATCH),Camera,Noodle,no - unplugged\n';
      story(w);
    },
    ftpOn(w) {
      SC.vmOn(w);
      w.kali.net.ftp = true;
      if (!w.fw.rules.some(r => r.name === 'Recipe FTP (TCP-In)')) SEC.fwAdd(w, { name: 'Recipe FTP (TCP-In)', group: '', dir: 'in', profile: 'All', action: 'Allow', protocol: 'TCP', localPort: '21', remoteAddr: 'Any', program: 'Any',
        desc: 'So the old label printer can fetch recipes over FTP. -Kiwi (4 years ago)' }, 'story').created = Date.now() - 4 * 365 * DAY;
      story(w);
    },
    ftpOff(w) { SC.ftpOn(w); const r = w.fw.rules.find(x => x.name === 'Recipe FTP (TCP-In)'); if (r) r.enabled = false; story(w); },
    rdpOn(w) { SC.vmOn(w); w.kali.net.rdp = ['LAPTOP-02', 'LAPTOP-04', 'LAPTOP-06']; story(w); },
    rdpOff(w) {
      SC.rdpOn(w);
      const x = SEC.gpo(w, 'Laptop Settings');
      if (x) x.settings.AllowRDP = { state: 'Disabled' };
      story(w);
    },
    evidenceOn(w) {
      SC.vmOn(w);
      const C = HOME + '/cases/crumble';
      if (!w.kali.fs[C + '/evidence.bin']) {
        putFile(w, C + '/evidence.bin', { bin: { type: peText, size: 612352, h: CRUMBLE, strs: ['!This program cannot be run in DOS mode.', '.text', '.rdata', '.data', '.reloc', 'KERNEL32.dll', 'ADVAPI32.dll', 'FindFirstFileW', 'FindNextFileW', 'MoveFileExW', 'CryptGenRandom',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'https://192.0.2.150/api/hello', 'https://update.crumble-cdn.example/api/hello', '\\\\DC01\\Recipes', '.crumbled', 'README_RESTORE_FILES.txt', 'Your recipes have been CRUMBLED!', 'Send 0.5 BTC to get them back.', 'k9!x$Qe7', 'GetTickCount', 'Sleep'] } }, 'story');
        putFile(w, C + '/notes-from-saffron.txt', { c: 'evidence.bin = the attachment Hazel opened (Cookie_Order_Form.pdf.exe), copied off FRONT-PC-01\nbefore it was wiped. DON\'T delete it. DON\'T run it. Just look.\n- Saffron\n' }, 'story');
        putFile(w, HOME + '/intel/known-bad.txt', { c: ['# Mochi Co. threat intel feed (shared by the bakery security group)', '# type    value                                                              name',
          `sha256  ${sha256('gumdrop stealer sample 7')}   GumdropStealer`, `sha256  ${CRUMBLE}   Crumble ransomware loader`, `sha256  ${sha256('jellyroll adware bundle')}   JellyRoll adware`,
          'ip      192.0.2.150                                                        Crumble C2 server', 'ip      192.0.2.88                                                         CoinMiner pool', 'ip      203.0.113.200                                                      SugarRAT C2 server',
          'domain  sweet-cookie-wholesale.example                                     Crumble phishing sender', 'domain  mochi-local.com                                                    Mochi Co. lookalike (phishing)'].join('\n') + '\n' }, 'story');
      }
      story(w);
    },
    evidenceOff(w) {
      SC.evidenceOn(w);
      if (!SEC.isBlocked(w, 'update.crumble-cdn.example')) w.portal.block.push({ value: 'update.crumble-cdn.example', kind: 'domain', action: 'Block', added: Date.now(), by: 'Administrator', expires: 'Never', notes: 'Crumble backup C2' });
      if (!SEC.fwBlocks(w, '192.0.2.151', 'out')) SEC.fwAdd(w, { name: 'Block Crumble backup C2 192.0.2.151', dir: 'out', action: 'Block', remoteAddr: '192.0.2.151', protocol: 'Any' }, 'story');
      story(w);
    },
    beaconOn(w) {
      SC.evidenceOn(w);
      if (!w.kali.fs[HOME + '/cases/office.pcap']) {
        w.kali.net.pcapT = Date.now() - 47 * MIN;
        putFile(w, HOME + '/cases/office.pcap', { pcap: 'office', bin: { type: 'pcap capture file, microsecond ts (little-endian) - version 2.4 (Ethernet, capture length 262144)', size: 61840, h: sha256('office pcap 5 minutes'), strs: ['www.videos.example', 'mochi-pos.example', 'dc01.mochi.local'] } }, 'story');
      }
      story(w);
    },
    beaconOff(w) {
      SC.beaconOn(w);
      const d = SEC.device(w, 'LAPTOP-04'); if (d) d.isolated = true;
      if (!SEC.fwBlocks(w, '203.0.113.200', 'out')) SEC.fwAdd(w, { name: 'Block SugarRAT C2 203.0.113.200', dir: 'out', action: 'Block', remoteAddr: '203.0.113.200', protocol: 'Any' }, 'story');
      story(w);
    },
    // Side job s11 (Linux+): Saffron's capture job from the SugarRAT hunt still runs every minute, and the disk is full.
    diskOn(w) {
      SC.vmOn(w);
      const k = ensure(w);
      putFile(w, cronPath('root'), { c: CRON_HELP + '\n# Saffron 12/01: grab office traffic for the beacon hunt, one file a minute.\n* * * * * ' + CAP_CMD + '\n', o: 'root', g: 'crontab', m: 0o600 }, 'story');
      mkdirs(w, CAPDIR); Object.assign(w.kali.fs[CAPDIR], { o: 'tcpdump', g: 'tcpdump', t: Date.now() });
      const files = 96, end = Math.floor(Date.now() / MIN) * MIN - MIN, room = diskInfo(w).avail, each = Math.floor(room / files);
      for (let i = 0; i < files; i++) addCapture(w, end - (files - 1 - i) * MIN, i === files - 1 ? room - each * (files - 1) : each);
      k.cap = { start: end - (files - 1) * MIN, last: Date.now(), each, stopped: 0 };
      story(w);
    },
    // Side job s12 (Linux+): SSH on the VM was set up in a hurry. Root may log in, passwords work, the private key is readable, and Ziggy's key is in authorized_keys.
    sshOn(w) {
      SC.vmOn(w);
      const k = ensure(w);
      putFile(w, '/etc/ssh/sshd_config', { c: SSHD_DEFAULT.replace('#PermitRootLogin prohibit-password', '# Setup week: on so Ziggy could copy files over. Turn back off!\nPermitRootLogin yes').replace('#PasswordAuthentication yes', 'PasswordAuthentication yes') }, 'story');
      putFile(w, AKEYS, { c: KIWI_KEY + '\n' + ZIGGY_KEY + '\n', t: Date.now() - 12 * DAY - 3 * HOUR }, 'story');
      w.kali.fs[PRIV].m = 0o644;
      k.s12 = true;
      Object.assign(svcOf(w, 'ssh'), { on: true, en: true, since: BOOT + 1560, pid: 812, cfg: sshdParse(w).vals });
      story(w);
    },
    ctfOn(w) {
      SC.vmOn(w);
      const C = HOME + '/ctf';
      if (!w.kali.fs[C + '/README.txt']) {
        putFile(w, C + '/README.txt', { c: ['MOCHI CO. CAPTURE THE FLAG  (practice day!)', '', 'Four flags are hiding in this folder. Each one looks like MOCHI{...}', '',
          'Flag 1: hiding in a hidden file. (What shows hidden files?)', 'Flag 2: somewhere in bakery.log, a big log file. Don\'t read 400 lines: search!', 'Flag 3: in secret-note.txt, but it\'s been base64-encoded.', 'Flag 4: inside mystery.bin. It\'s not a text file, but text hides inside.', '',
          'Write down each flag, then resolve the ticket. Hoo!'].join('\n') + '\n' }, 'story');
        putFile(w, C + '/.flag1.txt', { c: `Nice! Hidden files start with a dot.\n${FLAGS.one}\n` }, 'story');
        const r = rng(4242), who = ['oven-1', 'oven-2', 'mixer', 'fridge', 'register-1', 'register-2', 'proofer'], what = ['temperature ok', 'door opened', 'door closed', 'batch started', 'batch done', 'order received', 'order printed', 'self-test passed'], lines = [];
        const t0 = Date.now() - 9 * HOUR;
        for (let i = 0; i < 400; i++) { const d = new Date(t0 + i * 79000); lines.push(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} ${who[Math.floor(r() * who.length)]}: ${i === 266 ? 'note ' + FLAGS.two : what[Math.floor(r() * what.length)]}`); }
        putFile(w, C + '/bakery.log', { c: lines.join('\n') + '\n' }, 'story');
        putFile(w, C + '/secret-note.txt', { c: b64enc(`Kiwi's secret note: ${FLAGS.three}`) + '\n' }, 'story');
        putFile(w, C + '/mystery.bin', { bin: { type: 'data', size: 8192, h: sha256('ctf mystery blob'), strs: ['Gx7!q', 'mochi-ctf-2026', '#@!kf9', 'not a flag, keep looking', FLAGS.four, 'zz9pQ', 'END'] } }, 'story');
      }
      story(w);
    },
  };

  // ---------------- Linux admin (CompTIA Linux+): the disk, cron, services, SSH and the journal ----------------
  const MiB = 1048576, GiB = 1073741824;
  const DISK = { size: 80 * GiB, base: Math.round(24.6 * GiB) };
  // df's numbers: what Kali ships with (base), plus every file in the save. ext4 keeps 5% for root.
  function diskInfo(w) {
    let used = DISK.base;
    for (const n of Object.values(w.kali.fs)) if (n && !n.gone && !n.d && !n.sys) used += sizeOf(w, n);
    const reserve = Math.round(DISK.size * 0.05), avail = Math.max(0, DISK.size - reserve - used);
    return { size: DISK.size, used, avail, reserve, pct: Math.min(100, Math.ceil(used * 100 / (used + avail))), full: avail < 64 * MiB, rootFull: used >= DISK.size - MiB };
  }
  // Sizes the way df -h and du -h print them: 4.0K, 548M, 80G (rounded up, like coreutils).
  function hum(n) { const u = ['', 'K', 'M', 'G', 'T']; let i = 0, v = n; while (v >= 1024 && i < 4) { v /= 1024; i++; } if (!i) return String(n); const r = Math.ceil(v * 10) / 10; return (r < 10 ? r.toFixed(1) : String(Math.ceil(v))) + u[i]; }
  const noSpace = (sh, w) => (sh.root ? diskInfo(w).rootFull : diskInfo(w).full);

  // cron: every user's crontab is a file in /var/spool/cron/crontabs (only root and the owner can read it).
  const CAPDIR = '/var/log/mochi-capture', CRONDIR = '/var/spool/cron/crontabs', cronPath = u => CRONDIR + '/' + u;
  const CAP_CMD = '/usr/bin/tcpdump -i eth0 -G 60 -W 1 -w /var/log/mochi-capture/capture-\\%Y\\%m\\%d-\\%H\\%M.pcap';
  const CRON_HELP = ['# Edit this file to introduce tasks to be run by cron.', '#', '# Each task to run has to be defined through a single line', '# indicating with different fields when the task will be run', '# and what command to run for the task', '#',
    '# To define the time you can provide concrete values for', '# minute (m), hour (h), day of month (dom), month (mon),', '# and day of week (dow) or use \'*\' in these fields (for \'any\').', '#',
    '# For example, you can run a backup of all your user accounts', '# at 5 a.m every week with:', '# 0 5 * * 1 tar -zcf /var/backups/home.tgz /home/', '#', '# For more information see the manual pages of crontab(5) and cron(8)', '#', '# m h  dom mon dow   command'].join('\n') + '\n';
  const cronJobs = text => String(text || '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#') && !/^[A-Za-z_]+\s*=/.test(l));
  function cronErrors(text) {
    const F = ['minute', 'hour', 'day-of-month', 'month', 'day-of-week'], ok = /^(\*|\d+(-\d+)?|[a-z]{3})(\/\d+)?(,(\*|\d+(-\d+)?|[a-z]{3})(\/\d+)?)*$/i;
    const lines = String(text).split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim(); if (!l || l.startsWith('#') || /^[A-Za-z_]+\s*=/.test(l)) continue;
      if (/^@(reboot|yearly|annually|monthly|weekly|daily|midnight|hourly)\s+\S/.test(l)) continue;
      const f = l.split(/\s+/);
      for (let j = 0; j < 5; j++) if (!f[j] || !ok.test(f[j])) return { line: i + 1, what: F[j] };
      if (f.length < 6) return { line: i + 1, what: 'command' };
    }
    return null;
  }
  // Is anything still scheduling the tcpdump capture? (root's crontab, /etc/crontab or /etc/cron.d)
  function captureJob(w) {
    return [cronPath('root'), '/etc/crontab'].concat(kids(w, '/etc/cron.d')).some(p => { const n = nodeAt(w, p); return !!n && !n.d && !n.bin && cronJobs(textOf(w, n)).some(l => /tcpdump/.test(l)); });
  }
  const capName = t => { const d = new Date(t); return `${CAPDIR}/capture-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.pcap`; };
  // tcpdump drops root and writes as the tcpdump user, so it can't touch root's 5%: it stops when df says 100%.
  function addCapture(w, t, size) {
    w.kali.fs[capName(t)] = { pcap: 'office', bin: { type: 'pcap capture file, microsecond ts (little-endian) - version 2.4 (Ethernet, capture length 262144)', size, h: sha256('mochi capture ' + t), strs: ['www.videos.example', 'dc01.mochi.local', 'mochi-pos.example'] }, t: t + MIN - 1000, o: 'tcpdump', g: 'tcpdump', m: 0o644 };
  }
  // While the job is scheduled (and cron runs), every new minute brings a new capture file, until the disk is full again.
  function tick(w) {
    const cap = w.kali && w.kali.cap; if (!cap) return;
    const now = Date.now(), job = captureJob(w) && svcOn(w, 'cron');
    if (!job && !cap.stopped) cap.stopped = now; else if (job) cap.stopped = 0;
    const m0 = Math.floor(cap.last / MIN), m1 = Math.floor(now / MIN); cap.last = now;
    if (m1 <= m0 || !job || !isDir(nodeAt(w, CAPDIR))) return;
    for (let m = m0 + 1; m <= m1 && m <= m0 + 120; m++) { const d = diskInfo(w); if (d.avail <= 0) break; addCapture(w, m * MIN, Math.min(cap.each, d.avail)); }
  }

  // Services (systemd units). Kali ships with the SSH server switched off.
  const UNITS = {
    ssh: { desc: 'OpenBSD Secure Shell server', exe: 'sshd', pid: 812, cmd: 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', docs: ['man:sshd(8)', 'man:sshd_config(5)'], preset: 'disabled', mem: '2.3M', alias: ['sshd', 'openssh-server'] },
    cron: { desc: 'Regular background program processing daemon', exe: 'cron', pid: 455, cmd: '/usr/sbin/cron -f', docs: ['man:cron(8)'], preset: 'enabled', mem: '1.1M', alias: ['crond'] },
    rsyslog: { desc: 'System Logging Service', exe: 'rsyslogd', pid: 431, cmd: '/usr/sbin/rsyslogd -n -iNONE', docs: ['man:rsyslogd(8)', 'man:rsyslog.conf(5)'], preset: 'enabled', mem: '3.6M', alias: ['syslog'] },
    NetworkManager: { desc: 'Network Manager', exe: 'NetworkManager', pid: 412, cmd: '/usr/sbin/NetworkManager --no-daemon', docs: ['man:NetworkManager(8)'], preset: 'enabled', mem: '9.8M', alias: ['network-manager', 'networkmanager'] },
    apache2: { desc: 'The Apache HTTP Server', exe: 'apache2', pid: 1490, cmd: '/usr/sbin/apache2 -k start', docs: ['https://httpd.apache.org/docs/2.4/'], preset: 'disabled', mem: '7.4M', alias: ['apache', 'httpd'] },
    postgresql: { desc: 'PostgreSQL RDBMS', exe: 'postgres', pid: 1522, cmd: '/usr/lib/postgresql/17/bin/postgres -D /var/lib/postgresql/17/main', docs: [], preset: 'disabled', mem: '18.2M', alias: ['postgres'] },
  };
  const svcDefaults = () => ({ ssh: { on: false, en: false }, cron: { on: true, en: true }, rsyslog: { on: true, en: true }, NetworkManager: { on: true, en: true }, apache2: { on: false, en: false }, postgresql: { on: false, en: false } });
  const unitOf = name => { const s = String(name || '').replace(/\.service$/, ''); if (UNITS[s]) return s; return Object.keys(UNITS).find(k => lc(k) === lc(s) || UNITS[k].alias.includes(lc(s))) || null; };
  function svcOf(w, u) { const k = w.kali; if (!k.svc) k.svc = svcDefaults(); return k.svc[u] || (k.svc[u] = { on: false, en: false }); }
  const svcOn = (w, u) => !!svcOf(w, u).on;
  const pidOf = (w, u) => svcOf(w, u).pid || UNITS[u].pid;
  // Things you do show up in the journal (and in /var/log/auth.log or syslog).
  function jlog(w, u, src, m, auth, t) { const k = w.kali; k.jr = (k.jr || []).concat([{ t: t || Date.now(), u, src, m, auth: !!auth }]).slice(-250); }

  // sshd_config, read the way sshd reads it: the FIRST value for a setting wins, and Include files count where the Include line is.
  const SSHD_KEYS = 'port addressfamily listenaddress logingracetime permitrootlogin strictmodes maxauthtries maxsessions pubkeyauthentication authorizedkeysfile passwordauthentication permitemptypasswords kbdinteractiveauthentication challengeresponseauthentication usepam x11forwarding printmotd printlastlog tcpkeepalive usedns acceptenv subsystem include allowusers denyusers allowgroups denygroups clientaliveinterval clientalivecountmax banner permittunnel allowtcpforwarding allowagentforwarding gatewayports compression hostkey syslogfacility loglevel ciphers macs kexalgorithms authenticationmethods maxstartups match'.split(' ');
  const YESNO = 'strictmodes pubkeyauthentication passwordauthentication permitemptypasswords kbdinteractiveauthentication challengeresponseauthentication usepam x11forwarding printmotd printlastlog tcpkeepalive usedns allowagentforwarding'.split(' ');
  const SSHD_DEF = { port: '22', addressfamily: 'any', logingracetime: '120', permitrootlogin: 'prohibit-password', strictmodes: 'yes', maxauthtries: '6', maxsessions: '10', pubkeyauthentication: 'yes', authorizedkeysfile: '.ssh/authorized_keys .ssh/authorized_keys2',
    passwordauthentication: 'yes', permitemptypasswords: 'no', kbdinteractiveauthentication: 'yes', usepam: 'no', x11forwarding: 'no', printmotd: 'yes' };
  function sshdParse(w) {
    const set = {}, errs = []; let bad = 0;
    const read = (path, depth) => {
      const n = nodeAt(w, path); if (!n || n.d) return;
      let inMatch = false;
      (linesOf(w, n) || []).forEach((raw, i) => {
        const l = raw.replace(/\s+#.*$/, '').trim(); if (!l || l.startsWith('#')) return;
        const m = l.match(/^([^\s=]+)\s*=?\s*(.*)$/); const kw = lc(m[1]), v = m[2].trim(), lv = lc(v);
        if (!SSHD_KEYS.includes(kw)) { errs.push(`${path}: line ${i + 1}: Bad configuration option: ${m[1]}`); bad++; return; }
        if (!v) { errs.push(`${path} line ${i + 1}: no argument after keyword "${m[1]}"`); bad++; return; }
        if ((YESNO.includes(kw) && !['yes', 'no'].includes(lv)) || (kw === 'permitrootlogin' && !['yes', 'no', 'prohibit-password', 'without-password', 'forced-commands-only'].includes(lv))) { errs.push(`${path} line ${i + 1}: unsupported option "${v}".`); bad++; return; }
        if (kw === 'port' && !(/^\d+$/.test(v) && +v > 0 && +v < 65536)) { errs.push(`${path} line ${i + 1}: Badly formatted port number.`); bad++; return; }
        if (kw === 'match') { inMatch = true; return; }
        if (kw === 'include') { if (depth < 4) for (const p of includeFiles(w, v)) read(p, depth + 1); return; }
        if (inMatch || kw in set) return;
        set[kw] = YESNO.includes(kw) || kw === 'permitrootlogin' ? (lv === 'without-password' ? 'prohibit-password' : lv) : v;
      });
    };
    read('/etc/ssh/sshd_config', 0);
    if (bad) errs.push(`/etc/ssh/sshd_config: terminating, ${bad} bad configuration options`);
    return { vals: Object.assign({}, SSHD_DEF, set), set, errs };
  }
  function includeFiles(w, pat) {
    const out = [];
    for (const one of pat.split(/\s+/)) {
      const p = one.startsWith('/') ? one : '/etc/ssh/' + one, dir = parentOf(p), base = baseOf(p);
      const re = new RegExp('^' + base.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
      if (!/[*?]/.test(base)) { if (nodeAt(w, p)) out.push(p); continue; }
      out.push(...kids(w, dir).filter(k => re.test(baseOf(k)) && !nodeAt(w, k).d).sort());
    }
    return out;
  }
  // SSH keys: ssh-keygen -l prints a SHA256 fingerprint, and sshd writes the same one in the log when the key logs in.
  function fingerprint(line) {
    const blob = String(line).trim().split(/\s+/)[1] || '', h = sha256(blob), b = [];
    for (let i = 0; i < 64; i += 2) b.push(parseInt(h.slice(i, i + 2), 16));
    let o = ''; for (let i = 0; i < b.length; i += 3) { const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0); o += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '') + (i + 2 < b.length ? B64[n & 63] : ''); }
    return 'SHA256:' + o;
  }
  const AKEYS = HOME + '/.ssh/authorized_keys', PRIV = HOME + '/.ssh/id_ed25519';
  const keyLines = w => { const n = nodeAt(w, AKEYS); return n && !n.d ? (linesOf(w, n) || []).map(l => l.trim()).filter(l => l && !l.startsWith('#')) : []; };

  // The journal: Kali's boot, the services, the scenario's history, and what you did (w.kali.jr).
  function journal(w) {
    const k = w.kali, E = [], now = Date.now();
    const add = (t, u, src, m, auth) => E.push({ t, u, src, m, auth: !!auth });
    add(BOOT, 'kernel', 'kernel', 'Linux version 6.16.8+kali-amd64 (devel@kali.org) #1 SMP PREEMPT_DYNAMIC Kali 6.16.8-1kali1');
    add(BOOT + 140, 'kernel', 'kernel', 'Hypervisor detected: Microsoft Hyper-V');
    add(BOOT + 900, 'kernel', 'kernel', 'EXT4-fs (sda1): mounted filesystem with ordered data mode. Quota mode: none.');
    add(BOOT + 1400, 'rsyslog', 'systemd[1]', 'Started rsyslog.service - System Logging Service.');
    add(BOOT + 1410, 'cron', 'systemd[1]', 'Started cron.service - Regular background program processing daemon.');
    add(BOOT + 1420, 'cron', 'cron[455]', '(CRON) INFO (pidfile fd = 3)');
    add(BOOT + 1460, 'NetworkManager', 'NetworkManager[412]', '<info>  device (eth0): Activation: successful, device activated.');
    if (k.s12) {
      add(BOOT + 1500, 'ssh', 'systemd[1]', 'Starting ssh.service - OpenBSD Secure Shell server...');
      add(BOOT + 1560, 'ssh', 'sshd[812]', 'Server listening on 0.0.0.0 port 22.');
      add(BOOT + 1561, 'ssh', 'sshd[812]', 'Server listening on :: port 22.');
      add(BOOT + 1580, 'ssh', 'systemd[1]', 'Started ssh.service - OpenBSD Secure Shell server.');
    }
    for (let h = 1; h <= 8; h++) { const t = Math.floor((now - h * HOUR) / HOUR) * HOUR + 17 * MIN; if (t > BOOT) add(t, 'cron', `CRON[${21000 + h * 37}]`, '(root) CMD (cd / && run-parts --report /etc/cron.hourly)'); }
    if (k.cap) {
      const end = k.cap.stopped || now;
      for (let m = Math.max(Math.floor(k.cap.start / MIN), Math.floor((end - 25 * MIN) / MIN)); m * MIN <= end; m++) {
        const pid = 23000 + (m % 900);
        add(m * MIN + 1000, 'cron', `CRON[${pid}]`, `(root) CMD (${CAP_CMD})`);
        add(m * MIN + 1400, 'cron', `CRON[${pid}]`, '(CRON) info (No MTA installed, discarding output)');
      }
    }
    if (k.s12) {
      const kiwi = fingerprint(KIWI_KEY), zig = fingerprint(ZIGGY_KEY);
      const login = (t, ip, port, fp) => { const pid = 3000 + Math.floor(t / 1000) % 997; add(t, 'ssh', `sshd[${pid}]`, `Accepted publickey for kali from ${ip} port ${port} ssh2: ED25519 ${fp}`, true); add(t + 40, 'ssh', `sshd[${pid}]`, 'pam_unix(sshd:session): session opened for user kali(uid=1000) by (uid=0)', true); };
      login(now - 18 * DAY - 5 * HOUR, '10.0.0.10', 50214, kiwi);
      login(now - 12 * DAY - 2 * HOUR, '10.0.0.34', 51122, zig);
      login(now - 9 * DAY - 7 * HOUR, '10.0.0.34', 51388, zig);
      const nd = new Date(now - 6 * DAY); nd.setHours(3, 12, 0, 0); const night = nd.getTime(); // 3:12 a.m., six nights ago
      for (let i = 0; i < 7; i++) add(night + i * 9000, 'ssh', `sshd[${4100 + i}]`, i === 3 ? 'Failed password for invalid user admin from 10.0.0.34 port ' + (40400 + i * 17) + ' ssh2' : `Failed password for root from 10.0.0.34 port ${40400 + i * 17} ssh2`, true);
      add(night + 70000, 'ssh', 'sshd[4108]', 'error: maximum authentication attempts exceeded for root from 10.0.0.34 port 40541 ssh2 [preauth]', true);
      login(night + 95000, '10.0.0.34', 52211, zig);
      login(now - 2 * HOUR - 14 * MIN, '10.0.0.10', 50877, kiwi);
    }
    return E.concat(k.jr || []).sort((a, b) => a.t - b.t);
  }
  const jts = t => { const d = new Date(t); return `${MON[d.getMonth()]} ${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
  const iso = t => new Date(t).toISOString().replace(/\.(\d{3})Z$/, '.$1204+00:00');
  GEN.authlog = w => journal(w).filter(e => e.auth).map(e => `${iso(e.t)} kali ${e.src}: ${e.m}`).join('\n') + '\n';
  GEN.syslog = w => journal(w).filter(e => !e.auth).map(e => `${iso(e.t)} kali ${e.src}: ${e.m}`).join('\n') + '\n';

  function seed(w) {
    w.kali = { v: 2, fs: {}, net: {}, svc: svcDefaults() };
    for (const d of ['', '/Desktop', '/Documents', '/Downloads', '/Music', '/Pictures', '/Public', '/Templates', '/Videos']) w.kali.fs[HOME + d] = { d: 1, t: BOOT };
    w.kali.fs[HOME + '/.zshrc'] = { c: '# ~/.zshrc file for zsh interactive shells.\n# Kiwi was here: the two-line prompt is the Kali default.\nsetopt autocd\nHISTSIZE=1000\nalias ll=\'ls -l\'\nalias la=\'ls -A\'\n', t: BOOT };
    w.kali.fs[HOME + '/.face'] = { bin: { type: 'PNG image data, 96 x 96, 8-bit/color RGBA, non-interlaced', size: 4212, h: sha256('kali face'), strs: ['IHDR', 'IDAT', 'IEND'] }, t: BOOT };
    sshSeed(w);
    return w.kali;
  }
  // Your SSH keys: ~/.ssh is 700, the private key 600, and Kiwi's key may log in.
  function sshSeed(w) {
    const fs = w.kali.fs, t = BOOT - 40 * DAY;
    if (!fs[HOME + '/.ssh']) fs[HOME + '/.ssh'] = { d: 1, t, m: 0o700 };
    if (!fs[PRIV]) fs[PRIV] = { c: PRIV_KEY, t, m: 0o600 };
    if (!fs[PRIV + '.pub']) fs[PRIV + '.pub'] = { c: MY_KEY + '\n', t, m: 0o644 };
    if (!fs[AKEYS]) fs[AKEYS] = { c: KIWI_KEY + '\n', t, m: 0o600 };
    if (!fs[HOME + '/.ssh/known_hosts']) fs[HOME + '/.ssh/known_hosts'] = { c: `|1|${b64enc('dc01.mochi.local').slice(0, 27)}=|${b64enc('10.0.0.10 hashed').slice(0, 27)}= ssh-ed25519 ${KEY_B64('DC01 host key for the training game')}\n`, t, m: 0o644 };
  }
  function ensure(w) {
    if (w && !w.kali) seed(w);
    if (w && w.kali) {
      if (!w.kali.net) w.kali.net = {};
      if (!w.kali.svc) w.kali.svc = svcDefaults();
      if ((w.kali.v || 1) < 2) { sshSeed(w); w.kali.v = 2; }
    }
    return w && w.kali;
  }

  // ---------------- the shell ----------------
  // Every command gets (sh, args, io). io.out(x) / io.err(x) print a line (x is text, or [[text, cls], ...] for color).
  // io.stdin is an array of lines when something was piped in. Return a number: the exit code (0 = fine).
  const HELP = {
    ls: ['ls [-l] [-a] [-h] [-d] [folder]', 'Lists what\'s in a folder. -l shows details (permissions, owner, size), -a shows hidden files (names starting with a dot), -d shows the folder itself.'],
    cd: ['cd [folder]', 'Changes folder. cd .. goes up one, cd ~ (or just cd) goes home, cd - goes back.'],
    pwd: ['pwd', 'Prints the folder you are in (print working directory).'],
    cat: ['cat FILE...', 'Prints a file. Also joins files together.'],
    less: ['less FILE', 'Shows a file one screen at a time. Here it just prints it.'],
    head: ['head [-n N] FILE', 'The first 10 lines (or N).'],
    tail: ['tail [-n N] FILE', 'The last 10 lines (or N).'],
    touch: ['touch FILE', 'Makes an empty file (or updates its time).'],
    mkdir: ['mkdir [-p] FOLDER', 'Makes a folder. -p makes the folders above it too.'],
    rm: ['rm [-r] [-f] FILE...', 'Deletes files. There is no Recycle Bin! -r deletes a folder and everything inside it.'],
    rmdir: ['rmdir FOLDER', 'Deletes an empty folder.'],
    cp: ['cp [-r] FROM TO', 'Copies a file (-r for folders).'],
    mv: ['mv FROM TO', 'Moves or renames a file.'],
    nano: ['nano FILE', 'A small text editor. Ctrl+O saves, Ctrl+X exits.'],
    find: ['find [FOLDER] [-name PATTERN] [-type f|d]', 'Searches for files by name, like find ~ -name "*.txt".'],
    tree: ['tree [FOLDER]', 'Draws the folders and files as a tree.'],
    file: ['file FILE...', 'Says what kind of file something really is, whatever its name says.'],
    grep: ['grep [-i] [-v] [-c] [-n] [-r] [-o] PATTERN [FILE...]', 'Finds lines that contain PATTERN. -i ignores UPPER/lower case, -v shows lines that DON\'T match, -c counts, -n adds line numbers, -r searches folders.'],
    wc: ['wc [-l] [-w] [-c] [FILE]', 'Counts lines, words and bytes. wc -l counts lines.'],
    sort: ['sort [-n] [-h] [-r] [-u] [-k N]', 'Sorts lines. -n sorts numbers, -h sorts sizes like 4K and 2G, -r reverses, -u removes duplicates, -k N sorts by the Nth column.'],
    uniq: ['uniq [-c]', 'Squashes repeated lines next to each other. -c counts them. Usually after sort: sort | uniq -c'],
    cut: ['cut -d SEP -f N', 'Picks columns. cut -d , -f 1 takes the first column of a CSV.'],
    awk: ['awk [-F SEP] \'{print $N}\'', 'Prints columns. awk \'{print $3}\' prints the third word of every line.'],
    echo: ['echo TEXT', 'Prints text. Add > file.txt to save it, or >> file.txt to add it to the end of a file.'],
    base64: ['base64 [-d] [FILE]', 'Encodes text as base64, or decodes it with -d. Base64 is NOT encryption: anyone can decode it.'],
    strings: ['strings FILE', 'Pulls readable text out of a program or other binary file.'],
    sha256sum: ['sha256sum [-c] FILE...', 'Prints a file\'s SHA-256 hash: a fingerprint that changes if even one byte changes. -c checks files against a list of hashes.'],
    md5sum: ['md5sum FILE...', 'An older, weaker hash. Prefer sha256sum.'],
    sha1sum: ['sha1sum FILE...', 'An older hash. Prefer sha256sum.'],
    ip: ['ip a | ip route | ip neigh', 'Shows this VM\'s network addresses, routes and neighbors.'],
    ifconfig: ['ifconfig', 'The old way to show network addresses. ip a is the new way.'],
    ping: ['ping [-c N] HOST', 'Checks whether a computer answers. Runs until Ctrl+C, or N times with -c.'],
    nmap: ['nmap [-sn] [-sV] [-p PORTS] [-oN FILE] TARGETS', 'The network mapper. -sn just finds which devices are up. Without -sn it checks which ports (services) are open. -sV also guesses versions. Only scan networks you have permission to scan!'],
    curl: ['curl [-I] [-o FILE] URL', 'Fetches a web page (or just its headers with -I).'],
    wget: ['wget URL', 'Downloads a web page to a file.'],
    dig: ['dig [+short] NAME | dig -x IP', 'Asks DNS for a name\'s address (or -x for the name of an address).'],
    nslookup: ['nslookup NAME|IP', 'Asks DNS, the classic way.'],
    host: ['host NAME|IP', 'Asks DNS, the short way.'],
    whois: ['whois DOMAIN', 'Who registered a domain, and when. Brand-new domains are a red flag.'],
    tcpdump: ['tcpdump -r FILE [-n] [-c N] [FILTER]', 'Reads a packet capture. -n shows numbers instead of names. FILTER like: host 10.0.0.34, port 53, src 10.0.0.25 and port 443.'],
    ss: ['ss -tlnp', 'Lists network ports this VM is listening on. -t TCP, -u UDP, -l listening, -n numbers, -p which program (sudo shows root\'s programs).'],
    netstat: ['netstat -tuln', 'The old way to list listening ports. ss is the new way.'],
    ps: ['ps [aux]', 'Lists running programs (processes).'],
    whoami: ['whoami', 'Prints your user name.'], id: ['id', 'Your user and groups.'], hostname: ['hostname', 'This computer\'s name.'], uname: ['uname [-a]', 'Which Linux kernel this is.'],
    date: ['date', 'The date and time.'], uptime: ['uptime', 'How long the VM has been on.'], history: ['history', 'Commands you typed before. Press Up to bring them back.'],
    clear: ['clear', 'Clears the screen (or press Ctrl+L).'], sudo: ['sudo COMMAND', 'Runs one command as root, the all-powerful admin. Use it only when you have to.'],
    apt: ['sudo apt update', 'Installs and updates software.'], which: ['which COMMAND', 'Where a command lives.'], man: ['man COMMAND', 'The manual for a command.'],
    iwconfig: ['iwconfig', 'Shows wireless network cards (with Linux+, Kiwi lends you a USB Wi-Fi adapter: wlan0).'],
    nmcli: ['nmcli dev wifi list', 'NetworkManager. dev wifi list shows every Wi-Fi network nearby, with signal, channel and security (needs the Wi-Fi adapter from Linux+).'],
    iw: ['sudo iw dev wlan0 scan', 'Lists nearby Wi-Fi networks in detail: frequency, signal, channel and how they lock (needs the Wi-Fi adapter from Linux+).'],
    help: ['help', 'Lists the commands on this VM.'], exit: ['exit', 'Closes the terminal.'],
    chmod: ['chmod MODE FILE', 'Changes who can read, write or run a file. chmod 600 FILE: only you can read and write it. chmod +x FILE: make it runnable. 4 = read, 2 = write, 1 = run, for owner, group, everyone.'],
    chown: ['sudo chown USER[:GROUP] FILE', 'Changes who owns a file. Only root can do that.'],
    stat: ['stat [-c FORMAT] FILE', 'Everything about one file: size, owner, permissions (like 0644) and times. stat -c \'%a %n\' FILE prints just the number.'],
    df: ['df [-h] [FOLDER]', 'Shows how full each disk is. -h prints sizes like 12G instead of counting blocks.'],
    du: ['du [-s] [-h] [-d N] FOLDER...', 'Adds up the space that folders use. du -sh /var/log/* shows the size of everything in /var/log.'],
    crontab: ['crontab -l | -e | -r', 'Your scheduled jobs (cron). -l lists them, -e edits them, -r removes ALL of them, no questions asked. sudo crontab -l shows root\'s jobs.'],
    systemctl: ['systemctl status|start|stop|restart|reload|enable|disable SERVICE', 'Controls services: programs that run in the background, like ssh and cron. Looking is free; changing them needs sudo.'],
    service: ['service SERVICE status|start|stop|restart', 'The older way to control services. systemctl is the new way.'],
    journalctl: ['journalctl [-u SERVICE] [-n N] [-e] [-f]', 'Reads the system log (the journal). -u shows one service, -n N the last N lines, -f keeps watching.'],
    sshd: ['sudo sshd -t | sudo sshd -T', 'The SSH server program. -t tests the config for mistakes (it prints nothing if all is well). -T prints the settings it would really use.'],
    'ssh-keygen': ['ssh-keygen -l -f FILE', 'Shows the fingerprint of every SSH key in a file, so you can match keys to lines in the log.'],
    tee: ['tee [-a] FILE', 'Saves what is piped in to a file AND prints it. echo TEXT | sudo tee -a FILE adds a line to a file only root can write.'],
    sed: ['sed [-i] [-n] \'s/OLD/NEW/g\' | \'/PATTERN/d\' FILE', 'Edits text as it flows past. s/OLD/NEW/ swaps text, /PATTERN/d deletes matching lines, -i changes the file itself.'],
    kill: ['kill [-9] PID', 'Asks a program to stop, by its process ID (from ps aux). -9 forces it.'],
    pkill: ['pkill NAME', 'Stops programs by name.'], killall: ['killall NAME', 'Stops every program with that name.'],
  };
  const GROUPS = [
    ['Files and folders', ['ls', 'cd', 'pwd', 'cat', 'less', 'head', 'tail', 'touch', 'mkdir', 'rm', 'cp', 'mv', 'nano', 'find', 'tree', 'file']],
    ['Searching and text', ['grep', 'wc', 'sort', 'uniq', 'cut', 'awk', 'echo', 'base64', 'strings']],
    ['Hashes (file fingerprints)', ['sha256sum', 'md5sum']],
    ['Network', ['ip', 'ping', 'nmap', 'curl', 'dig', 'nslookup', 'whois', 'tcpdump', 'ss']],
    ['Wi-Fi (with Linux+)', ['iwconfig', 'nmcli', 'iw']],
    ['This computer', ['whoami', 'hostname', 'uname', 'date', 'ps', 'history', 'clear', 'sudo', 'man', 'exit']],
    ['Linux admin (Linux+)', ['df', 'du', 'crontab', 'systemctl', 'journalctl', 'chmod', 'chown', 'stat', 'sshd', 'ssh-keygen', 'tee', 'sed', 'kill', 'pkill']],
  ];
  const sleepMs = (sh, ms) => new Promise(res => { if (sh.o.fast || ms <= 0) return res(!sh.intr); const t0 = Date.now(); const tick = () => { if (sh.intr) return res(false); if (Date.now() - t0 >= ms) return res(true); setTimeout(tick, Math.min(60, ms)); }; tick(); });
  const errMissing = (cmd, p) => `${cmd}: ${p}: No such file or directory`;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const lsDate = t => { const d = new Date(t); return `${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${two(d.getHours())}:${two(d.getMinutes())}`; };
  const human = n => (n < 1024 ? String(n) : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + 'K' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + 'M');
  const nameCls = (n, nm) => (isDir(n) ? 'k-dir' : n.x ? 'k-exe' : /\.(zip|gz|tar)$/.test(nm) ? 'k-arc' : '');
  // read a file's lines for text tools; prints the error and returns null if it can't
  function readLines(sh, io, cmd, p) {
    const w = sh.w(), path = resolve(sh.cwd, p), n = nodeAt(w, path);
    if (!n) { io.err(errMissing(cmd, p)); return null; }
    if (n.d) { io.err(`${cmd}: ${p}: Is a directory`); return null; }
    if ((path.startsWith('/root') && !sh.root) || !canRead(sh, w, path, n)) { io.err(`${cmd}: ${p}: Permission denied`); return null; }
    stamp(w, 'kali:file:' + path, 'read', 'kali', cmd);
    const ls = linesOf(w, n);
    if (ls == null) return { bin: true, n, path };
    return { lines: ls, n, path };
  }
  function inputLines(sh, io, cmd, files) {
    if (!files.length) return io.stdin ? [{ lines: io.stdin, name: '' }] : (io.err(`${cmd}: nothing to read. Give it a file name, or pipe something in with |`), []);
    const out = [];
    for (const f of files) {
      const r = readLines(sh, io, cmd, f); if (!r) continue;
      if (r.bin) { io.err(`${cmd}: ${f}: binary file (try: file ${f}  or  strings ${f})`); continue; }
      out.push({ lines: r.lines, name: f });
    }
    return out;
  }
  function splitFlags(args, withValue) {
    const flags = {}, rest = []; let i = 0;
    while (i < args.length) {
      const a = args[i];
      if (a === '--') { rest.push(...args.slice(i + 1)); break; }
      if (/^--[a-z]/.test(a)) { const [k, v] = a.slice(2).split('='); flags[k] = v === undefined ? true : v; i++; continue; }
      if (/^-[A-Za-z]/.test(a)) {
        for (let j = 1; j < a.length; j++) {
          const c = a[j];
          if ((withValue || '').includes(c)) { flags[c] = a.slice(j + 1) || args[++i]; break; }
          if (/[A-Za-z]/.test(c)) flags[c] = true;
        }
        i++; continue;
      }
      if (/^-\d+$/.test(a)) { flags.n = a.slice(1); i++; continue; }
      rest.push(a); i++;
    }
    return { flags, rest };
  }
  const CMDS = {};
  const def = (names, fn) => names.split(' ').forEach(n => { CMDS[n] = fn; });

  def('help', (sh, args, io) => {
    io.out([['Commands on this Kali VM', 'k-b']]);
    for (const [g, list] of GROUPS) { io.out(''); io.out([[g, 'k-blue']]); for (const c of list) io.out([['  ' + c.padEnd(11), 'k-b'], [HELP[c][1].split('. ')[0].replace(/\.$/, '') + '.', '']]); }
    io.out('');
    io.out([['Tricks: ', 'k-b'], ['cmd | grep word  (pipe into another command)   cmd > file.txt  (save the output)   Tab finishes names   Up arrow brings back commands   Ctrl+C stops   man cmd  (manual)', '']]);
    return 0;
  });
  def('man', (sh, args, io) => {
    const c = args[0]; if (!c) { io.err('What manual page do you want?\nFor example, try \'man man\'.'); return 1; }
    const h = HELP[c]; if (!h) { io.err(`No manual entry for ${c}`); return 16; }
    io.out([[c.toUpperCase() + '(1)', 'k-b'], ['                      Kiwi\'s short manual', 'k-dim']]);
    io.out(''); io.out([['NAME', 'k-b']]); io.out(`       ${c} - ${h[1].split('. ')[0].replace(/\.$/, '')}`);
    io.out(''); io.out([['SYNOPSIS', 'k-b']]); io.out(`       ${h[0]}`);
    io.out(''); io.out([['DESCRIPTION', 'k-b']]); io.out(`       ${h[1]}`);
    return 0;
  });
  def('pwd', (sh, args, io) => { io.out(sh.cwd); return 0; });
  def('cd', (sh, args, io) => {
    const w = sh.w(); let to = args[0] === undefined ? HOME : args[0] === '-' ? sh.prev : resolve(sh.cwd, args[0]);
    if (args[0] === '-') io.out(tilde(to));
    const n = nodeAt(w, to);
    if (!n) { io.err(`cd: no such file or directory: ${args[0]}`); return 1; }
    if (!n.d) { io.err(`cd: not a directory: ${args[0]}`); return 1; }
    if ((n.lock || !(bitsFor('kali', to, n) & 1)) && !sh.root) { io.err(`cd: permission denied: ${args[0]}`); return 1; }
    sh.prev = sh.cwd; sh.cwd = to; return 0;
  });
  def('ls ll la', (sh, args, io, cmd) => {
    const w = sh.w();
    const { flags, rest } = splitFlags(args);
    if (cmd === 'll') flags.l = true;
    if (cmd === 'la') flags.A = true;
    const all = flags.a, almost = flags.A, long = flags.l, hu = flags.h;
    const targets = rest.length ? rest : ['.'];
    let code = 0;
    const show = (dir, list, label, single) => {
      if (label) io.out(label + ':');
      const items = list.map(p => ({ p, n: nodeAt(w, p), nm: single ? single : baseOf(p) }));
      if (all && !single) items.unshift({ p: dir, n: nodeAt(w, dir), nm: '.' }, { p: parentOf(dir), n: nodeAt(w, parentOf(dir)), nm: '..' });
      if (long) {
        if (!single) io.out(`total ${items.reduce((s, x) => s + Math.ceil(sizeOf(w, x.n) / 4096) * 4, 0)}`);
        const ow = Math.max(...items.map(x => ownerOf(x.p, x.n).length)), gw = Math.max(...items.map(x => groupOf(x.p, x.n).length));
        const sizes = items.map(x => (hu ? hum(sizeOf(w, x.n)) : String(sizeOf(w, x.n)))), sw = Math.max(...sizes.map(s => s.length));
        items.forEach((x, i) => io.out([[`${permStr(x.p, x.n)} ${x.n.d ? 2 : 1} ${ownerOf(x.p, x.n).padEnd(ow)} ${groupOf(x.p, x.n).padEnd(gw)} ${sizes[i].padStart(sw)} ${lsDate(x.n.t || BOOT)} `, ''], [x.nm, nameCls(x.n, x.nm)]]));
      } else if (io.piped || flags.n === '1') {
        // Into a pipe (or with -1), ls prints one name per line, so wc -l counts files.
        items.forEach(x => io.out([[x.nm, nameCls(x.n, x.nm)]]));
      } else if (items.length) {
        const segs = []; items.forEach((x, i) => { if (i) segs.push(['  ', '']); segs.push([x.nm, nameCls(x.n, x.nm)]); }); io.out(segs);
      }
    };
    targets.forEach((t, ti) => {
      const p = resolve(sh.cwd, t), n = nodeAt(w, p);
      if (!n) { io.err(`ls: cannot access '${t}': No such file or directory`); code = 2; return; }
      if (n.d && !flags.d && ((n.lock && !sh.root) || !canRead(sh, w, p, n))) { io.err(`ls: cannot open directory '${t}': Permission denied`); code = 2; return; }
      stamp(w, 'kali:file:' + p, 'read', 'kali', 'ls');
      if (!n.d || flags.d) { show(parentOf(p), [p], '', t); return; }
      const list = kids(w, p).filter(k => all || almost || !baseOf(k).startsWith('.'));
      if (ti && targets.length > 1) io.out('');
      show(p, list, targets.length > 1 ? t : '');
    });
    return code;
  });
  def('cat less more', (sh, args, io, cmd) => {
    const { flags, rest } = splitFlags(args);
    if (!rest.length) { if (io.stdin) { io.stdin.forEach(l => io.out(l)); return 0; } io.err(`${cmd}: give it a file name, like ${cmd} welcome.txt`); return 1; }
    let code = 0, num = 0;
    for (const f of rest) {
      const r = readLines(sh, io, cmd, f); if (!r) { code = 1; continue; }
      if (r.bin) {
        if (r.n.pcap) { io.out('\u00d4\u00c3\u00b2\u00a1\u0002\u0000\u0004\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0004\u0000\u0001\u0000\u0000\u0000E\u0000\u0000<\u00b1@\u0000@\u0006...'); io.out([['(That\'s a packet capture, not text. Read it with: tcpdump -r ' + f + ' -n)', 'k-dim']]); }
        else { io.out('MZ\u0090\u0000\u0003\u0000\u0000\u0000\u0004\u0000\u0000\u0000\u00ff\u00ff\u0000\u0000\u00b8\u0000\u0000\u0000\u0000\u0000\u0000\u0000@\u0000\u0000...'); io.out([['(That\'s a binary file, so it looks like gibberish. Try: file ' + f + '  or  strings ' + f + ')', 'k-dim']]); }
        continue;
      }
      for (const l of r.lines) io.out(flags.n ? `${String(++num).padStart(6)}\t${l}` : l);
    }
    return code;
  });
  def('head tail', (sh, args, io, cmd) => {
    const { flags, rest } = splitFlags(args, 'n');
    const n = Math.max(0, parseInt(flags.n || '10', 10) || 10);
    const srcs = inputLines(sh, io, cmd, rest);
    srcs.forEach((s, i) => { if (srcs.length > 1) { if (i) io.out(''); io.out(`==> ${s.name} <==`); } (cmd === 'head' ? s.lines.slice(0, n) : s.lines.slice(-n)).forEach(l => io.out(l)); });
    return srcs.length || io.stdin ? 0 : 1;
  });
  def('touch', (sh, args, io) => {
    const w = sh.w(); if (!args.length) { io.err('touch: missing file operand'); return 1; }
    let code = 0;
    for (const a of args) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (!nodeAt(w, parentOf(p))) { io.err(`touch: cannot touch '${a}': No such file or directory`); code = 1; continue; }
      if (!canW(sh, w, p)) { io.err(`touch: cannot touch '${a}': Permission denied`); code = 1; continue; }
      // An empty file needs no room on the disk, so touch still works when it's full.
      if (n) { if (w.kali.fs[p]) w.kali.fs[p].t = Date.now(); continue; }
      putFile(w, p, Object.assign({ c: '' }, mine(sh, p))); sh.changed();
    }
    return code;
  });
  def('mkdir', (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args);
    if (!rest.length) { io.err('mkdir: missing operand'); return 1; }
    let code = 0;
    for (const a of rest) {
      const p = resolve(sh.cwd, a);
      if (nodeAt(w, p)) { if (!flags.p) { io.err(`mkdir: cannot create directory '${a}': File exists`); code = 1; } continue; }
      if (!flags.p && !nodeAt(w, parentOf(p))) { io.err(`mkdir: cannot create directory '${a}': No such file or directory`); code = 1; continue; }
      if (!canW(sh, w, p)) { io.err(`mkdir: cannot create directory '${a}': Permission denied`); code = 1; continue; }
      if (noSpace(sh, w)) { io.err(`mkdir: cannot create directory '${a}': No space left on device`); code = 1; continue; }
      mkdirs(w, p, 'kali'); if (w.kali.fs[p]) Object.assign(w.kali.fs[p], mine(sh, p)); sh.changed();
    }
    return code;
  });
  def('rm rmdir', (sh, args, io, cmd) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args);
    if (!rest.length) { io.err(`${cmd}: missing operand`); return 1; }
    let code = 0;
    const rec = flags.r || flags.R || flags.recursive;
    for (const a of rest) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (p === '/' && cmd === 'rm' && rec) { io.err('rm: it is dangerous to operate recursively on \'/\''); io.err('rm: use --no-preserve-root to override this failsafe'); code = 1; continue; }
      if (!n) { if (!flags.f) { io.err(`${cmd}: cannot remove '${a}': No such file or directory`); code = 1; } continue; }
      if (n.d && cmd === 'rm' && !rec) { io.err(`rm: cannot remove '${a}': Is a directory`); code = 1; continue; }
      if (cmd === 'rmdir' && !n.d) { io.err(`rmdir: failed to remove '${a}': Not a directory`); code = 1; continue; }
      if (cmd === 'rmdir' && kids(w, p).length) { io.err(`rmdir: failed to remove '${a}': Directory not empty`); code = 1; continue; }
      // Deleting needs write permission on the folder it's in. In /tmp (the sticky bit) you may only delete your own files.
      if (!sh.root && (!writable(p) || p === HOME)) { io.err(`${cmd}: cannot remove '${a}': Permission denied`); code = 1; continue; }
      if (!sh.root && parentOf(p) === '/tmp' && ownerOf(p, n) !== 'kali') { io.err(`${cmd}: cannot remove '${a}': Operation not permitted`); code = 1; continue; }
      if (/^\/(proc|sys|dev)(\/|$)/.test(p)) { io.err(`${cmd}: cannot remove '${a}': Operation not permitted`); code = 1; continue; }
      if (sh.root && KEEP.includes(p)) { io.out([[`(Kiwi stopped that one: ${p} holds part of Linux itself, and deleting it would break the VM. Hoo! Delete the exact thing you mean.)`, 'k-dim']]); code = 1; continue; }
      if (sh.cwd === p || sh.cwd.startsWith(p + '/')) sh.cwd = parentOf(p);
      delPath(w, p, 'kali'); sh.changed();
      if (flags.v) io.out(`removed ${n.d ? 'directory ' : ''}'${a}'`);
    }
    return code;
  });
  // Folders the training VM won't let even root delete.
  const KEEP = ['/', '/bin', '/boot', '/etc', '/home', HOME, '/opt', '/root', '/tmp', '/usr', '/usr/bin', '/usr/lib', '/usr/sbin', '/usr/share', '/var', '/var/cache', '/var/lib', '/var/spool', '/var/spool/cron', CRONDIR, '/etc/ssh', '/etc/cron.d'];
  def('cp mv', (sh, args, io, cmd) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args);
    if (rest.length < 2) { io.err(`${cmd}: missing file operand`); return 1; }
    const dstArg = rest[rest.length - 1]; let dst = resolve(sh.cwd, dstArg);
    let code = 0;
    for (const a of rest.slice(0, -1)) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (!n) { io.err(`${cmd}: cannot stat '${a}': No such file or directory`); code = 1; continue; }
      const to = isDir(nodeAt(w, dst)) ? (dst === '/' ? '' : dst) + '/' + baseOf(p) : dst;
      if (n.d && cmd === 'cp' && !flags.r && !flags.R && !flags.a) { io.err(`cp: -r not specified; omitting directory '${a}'`); code = 1; continue; }
      if (to === p) { io.err(`${cmd}: '${a}' and '${dstArg}' are the same file`); code = 1; continue; }
      if (to.startsWith(p + '/')) { io.err(cmd === 'mv' ? `mv: cannot move '${a}' to a subdirectory of itself, '${dstArg}'` : `cp: cannot copy a directory, '${a}', into itself, '${dstArg}'`); code = 1; continue; }
      if (!nodeAt(w, parentOf(to))) { io.err(`${cmd}: cannot create regular file '${dstArg}': No such file or directory`); code = 1; continue; }
      if (cmd === 'cp' && !n.d && !canRead(sh, w, p, n)) { io.err(`cp: cannot open '${a}' for reading: Permission denied`); code = 1; continue; }
      if (!canW(sh, w, to) || (cmd === 'mv' && !sh.root && !writable(p))) { io.err(`${cmd}: cannot ${cmd === 'mv' ? 'move' : 'create'} '${a}': Permission denied`); code = 1; continue; }
      if (cmd === 'cp' && noSpace(sh, w)) { io.err(`cp: error writing '${dstArg}': No space left on device`); code = 1; continue; }
      for (const k of treeOf(w, p)) {
        const src = nodeAt(w, k), copy = JSON.parse(JSON.stringify(src));
        delete copy.sys; delete copy.lock; if (copy.gen) { copy.c = textOf(w, src); delete copy.gen; }
        copy.t = Date.now();
        // A copy belongs to whoever made it. A move keeps the owner.
        if (cmd === 'cp') { delete copy.o; delete copy.g; Object.assign(copy, mine(sh, to)); }
        w.kali.fs[to + k.slice(p.length)] = copy;
      }
      stamp(w, 'kali:file:' + to, 'create', 'kali', cmd);
      if (cmd === 'mv') delPath(w, p, 'kali');
      sh.changed();
    }
    return code;
  });
  def('nano vi vim', async (sh, args, io, cmd) => {
    const w = sh.w(); const a = args.filter(x => !x.startsWith('-'))[0];
    if (cmd !== 'nano') io.out([[`(${cmd} is famously hard to quit! Kiwi set this VM to open nano instead.)`, 'k-dim']]);
    if (!a) { io.err('nano: give it a file name, like nano notes.txt'); return 1; }
    const p = resolve(sh.cwd, a), n = nodeAt(w, p);
    if (n && n.d) { io.err(`nano: ${a} is a directory`); return 1; }
    if (n && n.bin) { io.err(`nano: ${a} is a binary file. Editing it would break it.`); return 1; }
    if (n && !canRead(sh, w, p, n)) { io.err(`nano: ${a}: Permission denied`); return 1; }
    if (!sh.o.edit) { io.err('nano: no screen here'); return 1; }
    const text = n ? textOf(w, n) : '';
    if (n) stamp(w, 'kali:file:' + p, 'read', 'kali', 'nano');
    const can = canW(sh, w, p);
    const res = await sh.o.edit(tilde(p), text, can);
    if (res == null || res === text) return 0;
    if (!can) { io.err(`nano: ${a}: Permission denied`); return 1; }
    if (!nodeAt(w, parentOf(p))) { io.err(`nano: ${a}: No such file or directory`); return 1; }
    if (noSpace(sh, w)) { io.err(`[ Error writing ${tilde(p)}: No space left on device ]`); return 1; }
    const base = Object.assign({}, n || {}); delete base.gen; delete base.sys;
    putFile(w, p, Object.assign(base, n ? {} : mine(sh, p), { c: res })); sh.changed();
    return 0;
  });
  def('find', (sh, args, io) => {
    const w = sh.w(); let start = '.', i = 0;
    if (args[0] && !args[0].startsWith('-')) { start = args[0]; i = 1; }
    let name = null, type = null, iname = false;
    for (; i < args.length; i++) { if (args[i] === '-name' || args[i] === '-iname') { iname = args[i] === '-iname'; name = args[++i]; } else if (args[i] === '-type') type = args[++i]; }
    const root = resolve(sh.cwd, start), rn = nodeAt(w, root);
    if (!rn) { io.err(`find: '${start}': No such file or directory`); return 1; }
    const re = name ? new RegExp('^' + name.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', iname ? 'i' : '') : null;
    const walk = p => {
      const n = nodeAt(w, p); if (!n) return;
      const show = start === '.' ? '.' + p.slice(root.length) : (start.replace(/\/$/, '') + p.slice(root.length));
      if ((!re || re.test(baseOf(p))) && (!type || (type === 'd') === !!n.d)) io.out(show || '.');
      if (n.d && !n.lock) for (const k of kids(w, p)) walk(k);
    };
    walk(root); return 0;
  });
  def('tree', (sh, args, io) => {
    const w = sh.w(); const t = args.find(a => !a.startsWith('-')) || '.', root = resolve(sh.cwd, t), all = args.includes('-a');
    if (!isDir(nodeAt(w, root))) { io.err(`${t} [error opening dir]`); return 2; }
    let nd = 0, nf = 0;
    io.out([[t, 'k-dir']]);
    const walk = (p, pre) => {
      const list = kids(w, p).filter(k => all || !baseOf(k).startsWith('.'));
      list.forEach((k, i) => {
        const n = nodeAt(w, k), last = i === list.length - 1;
        io.out([[pre + (last ? '\u2514\u2500\u2500 ' : '\u251c\u2500\u2500 '), ''], [baseOf(k), nameCls(n, baseOf(k))]]);
        if (n.d) { nd++; if (!n.lock) walk(k, pre + (last ? '    ' : '\u2502   ')); } else nf++;
      });
    };
    walk(root, ''); io.out(''); io.out(`${nd} director${nd === 1 ? 'y' : 'ies'}, ${nf} file${nf === 1 ? '' : 's'}`);
    return 0;
  });
  def('file', (sh, args, io) => {
    const w = sh.w(); if (!args.length) { io.err('Usage: file FILE...'); return 1; }
    for (const a of args) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (!n) { io.out(`${a}: cannot open \`${a}' (No such file or directory)`); continue; }
      stamp(w, 'kali:file:' + p, 'read', 'kali', 'file');
      let ty;
      if (n.d) ty = 'directory';
      else if (n.nul) ty = 'character special (1/3)';
      else if (n.bin) ty = n.bin.type;
      else { const t = textOf(w, n); ty = !t ? 'empty' : /\.csv$/.test(p) ? 'CSV ASCII text' : /^#!/.test(t) ? 'Bourne-Again shell script, ASCII text executable' : /[^\x00-\x7f]/.test(t) ? 'Unicode text, UTF-8 text' : 'ASCII text'; if (t && t.split('\n').some(l => l.length > 300)) ty += ', with very long lines'; }
      io.out(`${a}: ${ty}`);
    }
    return 0;
  });
  def('grep egrep', (sh, args, io, cmd) => {
    const { flags, rest } = splitFlags(args, 'e');
    let pat = flags.e != null ? flags.e : rest.shift();
    if (pat == null) { io.err('Usage: grep [OPTION]... PATTERNS [FILE]...'); return 2; }
    let re;
    try { re = new RegExp(flags.F ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : (cmd === 'egrep' || flags.E ? pat : pat.replace(/\\\|/g, '|')), flags.i ? 'gi' : 'g'); } catch (e) { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags.i ? 'gi' : 'g'); }
    if (flags.w) re = new RegExp('\\b(?:' + re.source + ')\\b', re.flags);
    const w = sh.w(); let srcs = [];
    if (flags.r || flags.R) {
      const roots = rest.length ? rest : ['.'];
      for (const r of roots) { const p = resolve(sh.cwd, r); const walk = q => { const n = nodeAt(w, q); if (!n || n.lock) return; if (n.d) kids(w, q).forEach(walk); else if (!n.bin) { stamp(w, 'kali:file:' + q, 'read', 'kali', 'grep'); srcs.push({ lines: linesOf(w, n), name: (r === '.' ? q.slice(sh.cwd.length + 1) : tilde(q)) }); } }; if (!nodeAt(w, p)) io.err(`grep: ${r}: No such file or directory`); else walk(p); }
    } else srcs = inputLines(sh, io, 'grep', rest);
    const multi = srcs.length > 1 || flags.r || flags.R;
    let hits = 0;
    for (const s of srcs) {
      let c = 0;
      s.lines.forEach((l, i) => {
        re.lastIndex = 0; const m = re.test(l); re.lastIndex = 0;
        if (m === !!flags.v) return;
        c++; hits++;
        if (flags.c || flags.l || flags.q) return;
        const pre = (multi ? s.name + ':' : '') + (flags.n ? (i + 1) + ':' : '');
        if (flags.o && !flags.v) { for (const mm of l.matchAll(re)) io.out([[pre, 'k-purple'], [mm[0], 'k-hit']]); return; }
        if (flags.v || io.piped) { io.out(pre + l); return; }
        const segs = pre ? [[pre, 'k-purple']] : []; let last = 0;
        for (const mm of l.matchAll(re)) { if (!mm[0]) break; segs.push([l.slice(last, mm.index), '']); segs.push([mm[0], 'k-hit']); last = mm.index + mm[0].length; }
        segs.push([l.slice(last), '']); io.out(segs);
      });
      if (flags.c) io.out((multi ? s.name + ':' : '') + c);
      if (flags.l && c) io.out(s.name);
    }
    return hits ? 0 : 1;
  });
  def('wc', (sh, args, io) => {
    const { flags, rest } = splitFlags(args);
    const srcs = inputLines(sh, io, 'wc', rest);
    const pick = !flags.l && !flags.w && !flags.c ? ['l', 'w', 'c'] : ['l', 'w', 'c'].filter(k => flags[k]);
    const tot = { l: 0, w: 0, c: 0 };
    for (const s of srcs) {
      const v = { l: s.lines.length, w: s.lines.join(' ').split(/\s+/).filter(Boolean).length, c: utf8(s.lines.join('\n') + (s.lines.length ? '\n' : '')).length };
      for (const k of pick) tot[k] += v[k];
      io.out(pick.map(k => (pick.length > 1 ? String(v[k]).padStart(4) : String(v[k]))).join(' ') + (s.name ? ' ' + s.name : ''));
    }
    if (srcs.length > 1) io.out(pick.map(k => String(tot[k]).padStart(4)).join(' ') + ' total');
    return 0;
  });
  def('sort', (sh, args, io) => {
    const { flags, rest } = splitFlags(args, 'kt');
    const srcs = inputLines(sh, io, 'sort', rest);
    let lines = srcs.flatMap(s => s.lines);
    const col = flags.k ? parseInt(flags.k, 10) : 0;
    const key = l => { if (!col) return l; const parts = flags.t ? l.split(flags.t) : l.trim().split(/\s+/); return parts[col - 1] || ''; };
    // -h understands sizes: 4.0K < 548M < 51G.
    const hnum = s => { const m = String(s).trim().match(/^(-?[\d.]+)\s*([KMGTPE]?)/i); return m ? parseFloat(m[1]) * Math.pow(1024, m[2] ? 'KMGTPE'.indexOf(m[2].toUpperCase()) + 1 : 0) : 0; };
    lines.sort((a, b) => { const x = key(a), y = key(b); if (flags.h) { const d = hnum(x) - hnum(y); if (d) return d; } else if (flags.n) { const d = (parseFloat(x) || 0) - (parseFloat(y) || 0); if (d) return d; } return x < y ? -1 : x > y ? 1 : 0; });
    if (flags.r) lines.reverse();
    if (flags.u) lines = lines.filter((l, i) => i === 0 || l !== lines[i - 1]);
    lines.forEach(l => io.out(l));
    return 0;
  });
  def('uniq', (sh, args, io) => {
    const { flags, rest } = splitFlags(args);
    const lines = inputLines(sh, io, 'uniq', rest).flatMap(s => s.lines);
    const groups = [];
    for (const l of lines) { if (groups.length && groups[groups.length - 1][0] === l) groups[groups.length - 1][1]++; else groups.push([l, 1]); }
    for (const [l, n] of groups) { if (flags.d && n < 2) continue; if (flags.u && n > 1) continue; io.out(flags.c ? `${String(n).padStart(7)} ${l}` : l); }
    return 0;
  });
  def('cut', (sh, args, io) => {
    const { flags, rest } = splitFlags(args, 'dfc');
    if (!flags.f && !flags.c) { io.err('cut: you must specify a list of bytes, characters, or fields'); return 1; }
    const sep = flags.d != null ? flags.d : '\t';
    const pickList = spec => { const out = []; for (const part of String(spec).split(',')) { const m = part.match(/^(\d*)-(\d*)$/); if (m) { const a = +(m[1] || 1), z = m[2] ? +m[2] : 999; for (let i = a; i <= z; i++) out.push(i); } else out.push(+part); } return out; };
    const lines = inputLines(sh, io, 'cut', rest).flatMap(s => s.lines);
    for (const l of lines) {
      if (flags.c) { const ix = pickList(flags.c); io.out(ix.map(i => l[i - 1] || '').join('')); continue; }
      const parts = l.split(sep); if (parts.length === 1) { io.out(l); continue; }
      io.out(pickList(flags.f).filter(i => i <= parts.length).map(i => parts[i - 1]).join(sep));
    }
    return 0;
  });
  def('awk', (sh, args, io) => {
    let sep = null, i = 0;
    if (args[0] && args[0].startsWith('-F')) { sep = args[0].length > 2 ? args[0].slice(2) : args[++i]; i++; }
    const prog = args[i], files = args.slice(i + 1);
    const m = prog && prog.trim().match(/^\{\s*print\s+(.+?)\s*;?\s*\}$/);
    if (!m) { io.err('awk: this training VM only knows programs like \'{print $1}\' or \'{print $3, $5}\''); return 2; }
    const fields = m[1].split(/\s*,\s*/);
    for (const l of inputLines(sh, io, 'awk', files).flatMap(s => s.lines)) {
      const parts = sep ? l.split(sep) : l.trim().split(/\s+/);
      io.out(fields.map(f => { if (f === '$0') return l; if (f === 'NF') return String(parts.length); const k = f.match(/^\$(\d+)$/); if (k) return parts[+k[1] - 1] || ''; const s = f.match(/^"(.*)"$/); return s ? s[1] : ''; }).join(' '));
    }
    return 0;
  });
  def('echo', (sh, args, io) => { const n = args[0] === '-n'; io.out((n || args[0] === '-e' ? args.slice(1) : args).join(' ')); return 0; });
  def('base64', (sh, args, io) => {
    const { flags, rest } = splitFlags(args);
    const src = inputLines(sh, io, 'base64', rest); if (!src.length) return 1;
    const text = src.flatMap(s => s.lines).join('\n');
    if (flags.d || flags.decode) {
      const out = b64dec(text);
      if (out == null) { io.err('base64: invalid input'); return 1; }
      out.replace(/\n$/, '').split('\n').forEach(l => io.out(l));
      const w = sh.w(); for (const f of rest) stamp(w, 'kali:file:' + resolve(sh.cwd, f), 'read', 'kali', 'base64');
      return 0;
    }
    const enc = b64enc(text + '\n'); for (let i = 0; i < enc.length; i += 76) io.out(enc.slice(i, i + 76));
    return 0;
  });
  def('strings', (sh, args, io) => {
    const { rest } = splitFlags(args, 'n');
    if (!rest.length) { io.err('Usage: strings FILE'); return 1; }
    const w = sh.w();
    for (const f of rest) {
      const p = resolve(sh.cwd, f), n = nodeAt(w, p);
      if (!n) { io.err(`strings: '${f}': No such file`); continue; }
      if (n.d) { io.err(`strings: Warning: '${f}' is a directory`); continue; }
      stamp(w, 'kali:file:' + p, 'read', 'kali', 'strings');
      (n.bin ? n.bin.strs : linesOf(w, n).filter(l => l.length >= 4)).forEach(s => io.out(s));
    }
    return 0;
  });
  def('sha256sum md5sum sha1sum', (sh, args, io, cmd) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args);
    const len = cmd === 'md5sum' ? 32 : cmd === 'sha1sum' ? 40 : 64;
    const hashFile = n => { const h = hashOf(w, n); return len === 64 ? h : sha256(cmd + h).slice(0, len); };
    if (flags.c) {
      const r = readLines(sh, io, cmd, rest[0] || ''); if (!r || r.bin) { if (r && r.bin) io.err(`${cmd}: ${rest[0]}: no properly formatted checksum lines found`); return 1; }
      let bad = 0, n = 0;
      for (const l of r.lines) {
        const m = l.match(/^([0-9a-fA-F]+)\s+\*?(.+)$/); if (!m) continue; n++;
        const p = resolve(parentOf(r.path), m[2].trim()), f = nodeAt(w, p);
        if (!f) { io.out([[`${m[2]}: FAILED open or read`, 'k-err']]); bad++; continue; }
        stamp(w, 'kali:file:' + p, 'read', 'kali', 'sha256');
        if (lc(hashFile(f)) === lc(m[1])) io.out([[`${m[2]}: `, ''], ['OK', 'k-ok']]); else { io.out([[`${m[2]}: `, ''], ['FAILED', 'k-err']]); bad++; }
      }
      if (!n) { io.err(`${cmd}: ${rest[0]}: no properly formatted checksum lines found`); return 1; }
      if (bad) io.err(`${cmd}: WARNING: ${bad} computed checksum${bad === 1 ? '' : 's'} did NOT match`);
      return bad ? 1 : 0;
    }
    if (!rest.length) { if (io.stdin) { io.out(`${len === 64 ? sha256(io.stdin.join('\n') + '\n') : sha256(cmd + io.stdin.join('\n')).slice(0, len)}  -`); return 0; } io.err(`${cmd}: give it a file name`); return 1; }
    let code = 0;
    for (const a of rest) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (!n) { io.err(`${cmd}: ${a}: No such file or directory`); code = 1; continue; }
      if (n.d) { io.err(`${cmd}: ${a}: Is a directory`); code = 1; continue; }
      stamp(w, 'kali:file:' + p, 'read', 'kali', 'sha256');
      io.out(`${hashFile(n)}  ${a}`);
    }
    return code;
  });
  def('whoami', (sh, args, io) => { io.out(sh.root ? 'root' : 'kali'); return 0; });
  def('id', (sh, args, io) => { io.out(sh.root ? 'uid=0(root) gid=0(root) groups=0(root)' : 'uid=1000(kali) gid=1000(kali) groups=1000(kali),4(adm),20(dialout),24(cdrom),27(sudo),29(audio),44(video),46(plugdev),100(users),106(netdev),140(wireshark)'); return 0; });
  def('hostname', (sh, args, io) => { io.out(args[0] === '-I' ? ME + ' ' : 'kali'); return 0; });
  def('uname', (sh, args, io) => { io.out(args.includes('-a') ? 'Linux kali 6.16.8+kali-amd64 #1 SMP PREEMPT_DYNAMIC Kali 6.16.8-1kali1 x86_64 GNU/Linux' : args.includes('-r') ? '6.16.8+kali-amd64' : 'Linux'); return 0; });
  def('date', (sh, args, io) => { const d = new Date(); let tz = ''; try { tz = d.toLocaleTimeString('en-US', { timeZoneName: 'short' }).split(' ').pop(); } catch (e) { tz = ''; } io.out(`${DOW[d.getDay()]} ${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${d.toTimeString().slice(0, 8)} ${tz ? tz + ' ' : ''}${d.getFullYear()}`); return 0; });
  def('uptime', (sh, args, io) => { const up = Date.now() - BOOT, d = Math.floor(up / DAY), h = Math.floor(up % DAY / HOUR), m = Math.floor(up % HOUR / MIN); io.out(` ${new Date().toTimeString().slice(0, 8)} up ${d} days, ${String(h).padStart(2)}:${two(m)},  1 user,  load average: 0.08, 0.04, 0.01`); return 0; });
  def('history', (sh, args, io) => { sh.hist.forEach((h, i) => io.out(`${String(i + 1).padStart(5)}  ${h}`)); return 0; });
  def('clear', (sh, args, io) => { if (sh.o.clear) sh.o.clear(); return 0; });
  def('exit logout', (sh, args, io) => { if (sh.o.exit) sh.o.exit(); return 0; });
  def('which', (sh, args, io) => { let c = 0; for (const a of args) { if (CMDS[a]) io.out(`/usr/${['sshd', 'service'].includes(a) ? 's' : ''}bin/${a}`); else { io.err(`${a} not found`); c = 1; } } return c; });
  // ---- Linux admin (Linux+): permissions, disks, cron, services, logs and SSH ----
  // chmod MODE: 600 (octal) or u+x,go-w (symbolic). Without u/g/o, + and = skip what the umask (022) hides, like the real chmod.
  function applyMode(old, spec, isD) {
    if (/^[0-7]{1,4}$/.test(spec)) { const v = parseInt(spec, 8); return spec.length <= 3 && isD ? (old & 0o6000) | v : v; }
    let m = old;
    for (const cl of spec.split(',')) {
      const [, who0, op, perms] = cl.match(/^([ugoa]*)([-+=])([rwxXst]*|[ugo])$/);
      const who = !who0 || who0.includes('a') ? 'ugo' : who0, um = who0 ? 0 : 0o022;
      const copy = /^[ugo]$/.test(perms) ? (m >> { u: 6, g: 3, o: 0 }[perms]) & 7 : null;
      for (const c of who) {
        const s = { u: 6, g: 3, o: 0 }[c], spBit = { u: 0o4000, g: 0o2000, o: 0o1000 }[c];
        let b = copy != null ? copy : 0;
        if (copy == null) for (const ch of perms) b |= ch === 'r' ? 4 : ch === 'w' ? 2 : ch === 'x' ? 1 : ch === 'X' && (isD || (old & 0o111)) ? 1 : 0;
        if (op !== '-') b &= ~((um >> s) & 7);
        const sp = (perms.includes('s') && c !== 'o') || (perms.includes('t') && c === 'o') ? spBit : 0;
        if (op === '+') m |= (b << s) | sp;
        else if (op === '-') m &= ~((b << s) | sp);
        else m = (m & ~((7 << s) | spBit)) | (b << s) | sp;
      }
    }
    return m;
  }
  const MODE_RE = /^([0-7]{1,4}|[ugoa]*[-+=]([rwxXst]*|[ugo])(,[ugoa]*[-+=]([rwxXst]*|[ugo]))*)$/;
  // Changing a system file copies it into the save first (SYS itself never changes).
  const own = (w, p) => { if (!w.kali.fs[p]) w.kali.fs[p] = JSON.parse(JSON.stringify(nodeAt(w, p))); return w.kali.fs[p]; };
  const USERS = { root: 0, daemon: 1, bin: 2, sys: 3, 'www-data': 33, nobody: 65534, messagebus: 100, tcpdump: 104, sshd: 105, postgres: 120, kali: 1000 };
  const GIDS = { root: 0, adm: 4, tty: 5, cdrom: 24, sudo: 27, audio: 29, 'www-data': 33, utmp: 43, video: 44, plugdev: 46, users: 100, crontab: 105, netdev: 106, tcpdump: 110, postgres: 126, wireshark: 140, 'systemd-journal': 999, kali: 1000, nogroup: 65534 };
  def('chmod', (sh, args, io) => {
    const w = sh.w(), rec = args.some(a => /^-[cfv]*R[cfvR]*$/.test(a)) || args.includes('--recursive'), verb = args.some(a => /^-[cfR]*v[cfvR]*$/.test(a));
    const rest = args.filter(a => !/^-[Rvcf]+$/.test(a) && a !== '--recursive');
    if (rest.length < 2) { io.err(rest.length ? `chmod: missing operand after '${rest[0]}'` : 'chmod: missing operand'); io.err('Try \'chmod --help\' for more information.'); return 1; }
    const mode = rest[0];
    if (!MODE_RE.test(mode)) { io.err(`chmod: invalid mode: '${mode}'`); io.err('Try \'chmod --help\' for more information.'); return 1; }
    let code = 0;
    for (const a of rest.slice(1)) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (!n) { io.err(`chmod: cannot access '${a}': No such file or directory`); code = 1; continue; }
      for (const k of rec && n.d ? treeOf(w, p).sort() : [p]) {
        const kn = nodeAt(w, k), shown = a + k.slice(p.length);
        // Only the owner (or root) may change a file's permissions.
        if ((!sh.root && ownerOf(k, kn) !== 'kali') || /^\/(proc|sys)(\/|$)/.test(k)) { io.err(`chmod: changing permissions of '${shown}': Operation not permitted`); code = 1; continue; }
        const old = modeOf(k, kn), nm = applyMode(old, mode, !!kn.d);
        if (verb) io.out(nm === old ? `mode of '${shown}' retained as ${octal(old)} (${permStr(k, kn).slice(1)})` : `mode of '${shown}' changed from ${octal(old)} (${permStr(k, kn).slice(1)}) to ${octal(nm)} (${permStr(k, Object.assign({}, kn, { m: nm })).slice(1)})`);
        if (nm === old) continue;
        const f = own(w, k); f.m = nm; if (!f.d) f.x = nm & 0o100 ? 1 : 0;
        stamp(w, 'kali:file:' + k, 'chmod', 'kali', octal(nm)); sh.changed();
      }
    }
    return code;
  });
  def('chown', (sh, args, io) => {
    const w = sh.w(), rec = args.some(a => /^-[cfvh]*R[cfvhR]*$/.test(a));
    const rest = args.filter(a => !/^-[Rvcfh]+$/.test(a));
    if (rest.length < 2) { io.err(rest.length ? `chown: missing operand after '${rest[0]}'` : 'chown: missing operand'); io.err('Try \'chown --help\' for more information.'); return 1; }
    const spec = rest[0], ci = spec.indexOf(':'), user = ci < 0 ? spec : spec.slice(0, ci), grp = ci < 0 ? null : (spec.slice(ci + 1) || user || null);
    if (user && !(user in USERS)) { io.err(`chown: invalid user: '${spec}'`); return 1; }
    if (grp && !(grp in GIDS)) { io.err(`chown: invalid group: '${spec}'`); return 1; }
    let code = 0;
    for (const a of rest.slice(1)) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (!n) { io.err(`chown: cannot access '${a}': No such file or directory`); code = 1; continue; }
      for (const k of rec && n.d ? treeOf(w, p).sort() : [p]) {
        const shown = a + k.slice(p.length);
        // Giving a file away is root's job, even for files you own.
        if (!sh.root || /^\/(proc|sys)(\/|$)/.test(k)) { io.err(`chown: changing ownership of '${shown}': Operation not permitted`); code = 1; continue; }
        const f = own(w, k); if (user) f.o = user; if (grp) f.g = grp;
        stamp(w, 'kali:file:' + k, 'chown', 'kali', spec); sh.changed();
      }
    }
    return code;
  });
  const uidOf = u => (u in USERS ? USERS[u] : 1000), gidOf = g => (g in GIDS ? GIDS[g] : 1000);
  const ftype = (w, n) => (n.d ? 'directory' : n.nul ? 'character special file' : sizeOf(w, n) ? 'regular file' : 'regular empty file');
  const tzOff = d => { const o = -d.getTimezoneOffset(); return (o < 0 ? '-' : '+') + two(Math.floor(Math.abs(o) / 60)) + two(Math.abs(o) % 60); };
  const longT = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}${String(t % 997 * 1003).padStart(6, '0').slice(0, 6)} ${tzOff(d)}`; };
  def('stat', (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args, 'c');
    const fmt = flags.c || flags.format || flags.printf;
    if (!rest.length) { io.err('stat: missing operand'); io.err('Try \'stat --help\' for more information.'); return 1; }
    let code = 0;
    for (const a of rest) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (!n) { io.err(`stat: cannot statx '${a}': No such file or directory`); code = 1; continue; }
      stamp(w, 'kali:file:' + p, 'read', 'kali', 'stat');
      const m = modeOf(p, n), o = ownerOf(p, n), g = groupOf(p, n), size = sizeOf(w, n), t = n.t || BOOT;
      if (fmt) { io.out(String(fmt).replace(/\\n/g, '').replace(/%([aAUGugnsFyY%])/g, (x, k) => String({ a: (m & 0o7777).toString(8), A: permStr(p, n), U: o, G: g, u: uidOf(o), g: gidOf(g), n: a, s: size, F: ftype(w, n), y: longT(t), Y: Math.floor(t / 1000), '%': '%' }[k]))); continue; }
      io.out(`  File: ${a}`);
      io.out(`  Size: ${String(size).padEnd(15)}Blocks: ${String(Math.ceil(size / 4096) * 8).padEnd(10)} IO Block: 4096   ${ftype(w, n)}`);
      io.out(`Device: 8,1\tInode: ${1300000 + parseInt(sha256(p).slice(0, 5), 16) % 400000}     Links: ${n.d ? 2 : 1}`);
      io.out(`Access: (${octal(m)}/${permStr(p, n)})  Uid: (${String(uidOf(o)).padStart(5)}/${o.padStart(8)})   Gid: (${String(gidOf(g)).padStart(5)}/${g.padStart(8)})`);
      io.out(`Access: ${longT(t)}`); io.out(`Modify: ${longT(t)}`); io.out(`Change: ${longT(t)}`); io.out(` Birth: ${longT(t)}`);
    }
    return code;
  });

  // df: how full each filesystem is. The VM's disk is /dev/sda1; the rest are small memory filesystems.
  const MOUNTS = [['udev', 1.9 * GiB, 0, '/dev'], ['tmpfs', 392 * MiB, 1.1 * MiB, '/run'], null, ['tmpfs', 1.96 * GiB, 0, '/dev/shm'], ['tmpfs', 5 * MiB, 0, '/run/lock'], ['tmpfs', 392 * MiB, 108 * 1024, '/run/user/1000']];
  def('df', (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args);
    const H = flags.h || flags['human-readable'], d = diskInfo(w);
    const rows = MOUNTS.map(m => (m ? { fs: m[0], size: m[1], used: m[2], avail: m[1] - m[2], mnt: m[3] } : { fs: '/dev/sda1', size: d.size, used: d.used, avail: d.avail, mnt: '/', root: 1 }));
    let pick = rows, code = 0;
    if (rest.length) {
      pick = [];
      for (const a of rest) {
        const p = resolve(sh.cwd, a);
        if (!nodeAt(w, p)) { io.err(`df: ${a}: No such file or directory`); code = 1; continue; }
        pick.push(/^\/dev(\/|$)/.test(p) ? rows[0] : rows[2]);
      }
      if (!pick.length) return 1;
    }
    stamp(w, 'kali:df', 'read', 'kali', rest.join(' '));
    const num = v => (H ? hum(Math.round(v)) : String(Math.ceil(v / 1024))), W = H ? 5 : 9;
    const pct = r => (r.used ? Math.min(100, Math.ceil(r.used * 100 / (r.used + r.avail))) : 0) + '%';
    io.out(H ? `${'Filesystem'.padEnd(14)} ${'Size'.padStart(W)} ${'Used'.padStart(W)} ${'Avail'.padStart(W)} Use% Mounted on` : `${'Filesystem'.padEnd(14)} ${'1K-blocks'.padStart(W)} ${'Used'.padStart(W)} ${'Available'.padStart(W)} Use% Mounted on`);
    for (const r of pick) {
      const line = `${r.fs.padEnd(14)} ${num(r.size).padStart(W)} ${num(r.used).padStart(W)} ${num(r.avail).padStart(W)} ${pct(r).padStart(4)} ${r.mnt}`;
      io.out(r.root && d.pct >= 90 ? [[line, 'k-err']] : line);
    }
    return code;
  });
  // du: adds up what folders use, in 4K blocks. These folders hold Linux itself (more than the VM lists).
  const EXTRA = { '/usr/lib': 10.9 * GiB, '/usr/share': 7.9 * GiB, '/usr/bin': 1.2 * GiB, '/usr/sbin': 60 * MiB, '/var/lib': 2.4 * GiB, '/var/cache': 1.3 * GiB, '/opt': 480 * MiB, '/boot': 182 * MiB, '/etc': 11 * MiB };
  const blk = n => Math.ceil(n / 4096) * 4096;
  def('du', (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args, 'd');
    const H = flags.h || flags['human-readable'], S = flags.s || flags.summarize, all = flags.a || flags.all;
    const md = flags.d != null ? flags.d : flags['max-depth'];
    const maxD = md != null && md !== true ? parseInt(md, 10) : S ? 0 : Infinity;
    const show = v => (H ? hum(v) : String(Math.ceil(v / 1024)));
    let code = 0, total = 0;
    const walk = (p, shown, depth) => {
      const n = nodeAt(w, p);
      if (!n.d) { const s = blk(sizeOf(w, n)); if (depth === 0 || (all && depth <= maxD)) io.out(`${show(s)}\t${shown}`); return s; }
      let s = 4096 + Math.round(EXTRA[p] || 0);
      if (!sh.root && (n.lock || !(bitsFor('kali', p, n) & 4))) { io.err(`du: cannot read directory '${shown}': Permission denied`); code = 1; }
      else for (const k of kids(w, p)) s += walk(k, (shown === '/' ? '' : shown.replace(/\/$/, '')) + '/' + baseOf(k), depth + 1);
      if (depth <= maxD) io.out(`${show(s)}\t${shown}`);
      return s;
    };
    for (const a of rest.length ? rest : ['.']) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (!n) { io.err(`du: cannot access '${a}': No such file or directory`); code = 1; continue; }
      stamp(w, 'kali:du:' + p, 'read', 'kali', a);
      total += walk(p, a, 0);
    }
    if (flags.c || flags.total) io.out(`${show(total)}\ttotal`);
    return code;
  });

  // crontab: each user's scheduled jobs. The crontab program may read and write the spool folder for you.
  const CRON_TMP = '/tmp/crontab.Hq3kT2/crontab';
  def('crontab', async (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args, 'u');
    const me = sh.root ? 'root' : 'kali', note = io.note || io.err;
    if (flags.u && !sh.root) { io.err('must be privileged to use -u'); return 1; }
    const user = flags.u || me;
    if (!(user in USERS)) { io.err(`crontab: user '${user}' unknown`); return 1; }
    const path = cronPath(user), n = nodeAt(w, path), id = 'kali:cron:' + user;
    const jc = what => jlog(w, 'cron', `crontab[${5100 + Date.now() % 800}]`, `(${me}) ${what} (${user})`);
    if (flags.l) {
      stamp(w, id, 'read', 'kali');
      if (!n) { io.err(`no crontab for ${user}`); return 1; }
      jc('LIST'); (linesOf(w, n) || []).forEach(l => io.out(l)); return 0;
    }
    if (flags.r) {
      if (!n) { io.err(`no crontab for ${user}`); return 1; }
      delete w.kali.fs[path];
      stamp(w, id, 'delete', 'kali'); jc('DELETE'); sh.changed(); return 0;
    }
    const install = (text, from) => {
      const e = cronErrors(text);
      if (e) { io.err(`"${from}":${e.line}: bad ${e.what}`); io.err('errors in crontab file, can\'t install.'); return 1; }
      if (text && !text.endsWith('\n')) text += '\n';
      mkdirs(w, CRONDIR);
      w.kali.fs[path] = { c: text, t: Date.now(), o: user, g: 'crontab', m: 0o600 };
      stamp(w, id, n ? 'write' : 'create', 'kali'); jc('REPLACE');
      jlog(w, 'cron', `cron[${pidOf(w, 'cron')}]`, `(${user}) RELOAD (crontabs/${user})`, false, Date.now() + 1000);
      sh.changed(); return 0;
    };
    if (flags.e) {
      if (!sh.o.edit) { io.err('crontab: no screen here'); return 1; }
      if (!n) note(`no crontab for ${user} - using an empty one`);
      // The temporary copy goes in /tmp, and that needs room. Root still has the disk's 5% reserve.
      if (noSpace(sh, w)) { io.err(`crontab: error while writing new crontab to ${CRON_TMP}`); io.err(`${CRON_TMP}: No space left on device`); return 1; }
      stamp(w, id, 'read', 'kali'); jc('BEGIN EDIT');
      const text = n ? textOf(w, n) : '';
      const res = await sh.o.edit(CRON_TMP, text, true);
      jc('END EDIT');
      if (res == null || res === text) { note('crontab: no changes made to crontab'); return 0; }
      note('crontab: installing new crontab');
      return install(res, CRON_TMP);
    }
    if (rest[0]) {
      let text;
      if (rest[0] === '-') text = (io.stdin || []).join('\n') + '\n';
      else { const r = readLines(sh, io, 'crontab', rest[0]); if (!r) return 1; if (r.bin) { io.err(`crontab: ${rest[0]}: not a text file`); return 1; } text = r.lines.join('\n') + '\n'; }
      return install(text, rest[0] === '-' ? '-' : resolve(sh.cwd, rest[0]));
    }
    io.err('crontab: usage error: file name must be specified for replace');
    io.err('usage:\tcrontab [-u user] file'); io.err('\tcrontab [ -u user ] [ -i ] { -e | -l | -r }');
    return 1;
  });

  // ---- services (systemd) ----
  const unitFile = u => `/usr/lib/systemd/system/${u}.service`;
  const tzName = () => { try { return new Date().toLocaleTimeString('en-US', { timeZoneName: 'short' }).split(' ').pop(); } catch (e) { return 'UTC'; } };
  const sinceStr = t => { const d = new Date(t); return `${DOW[d.getDay()]} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} ${tzName()}`; };
  function ago(t) {
    const s = Math.max(0, Math.floor((Date.now() - t) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    if (d) return `${d} day${d > 1 ? 's' : ''}${h ? ` ${h}h` : ''} ago`;
    if (h) return `${h}h ${m}min ago`;
    if (m) return `${m}min ${s % 60}s ago`;
    return `${s}s ago`;
  }
  const jline = e => `${jts(e.t)} kali ${e.src}: ${e.m}`;
  const jcls = e => (/fail|error|invalid|exceeded|denied/i.test(e.m) ? 'k-err' : '');
  const capRunning = w => { const k = w.kali, cap = k.cap, min = Math.floor(Date.now() / MIN); return cap && captureJob(w) && svcOn(w, 'cron') && isDir(nodeAt(w, CAPDIR)) && diskInfo(w).avail > 0 && cap.killed !== min ? 23002 + (min % 900) : 0; };
  // Start a service. ssh checks its config first (ExecStartPre=/usr/sbin/sshd -t): with a mistake in it, ssh doesn't start.
  function svcStart(w, u) {
    const U = UNITS[u], s = svcOf(w, u), name = u + '.service', now = Date.now(), sysd = m => jlog(w, u, 'systemd[1]', m);
    sysd(`Starting ${name} - ${U.desc}...`);
    if (u === 'ssh') {
      const chk = sshdParse(w);
      if (chk.errs.length) {
        const pid = 4400 + now % 500;
        chk.errs.forEach(e => jlog(w, u, `sshd[${pid}]`, e));
        sysd(`${name}: Control process exited, code=exited, status=255/EXCEPTION`); sysd(`${name}: Failed with result 'exit-code'.`); sysd(`Failed to start ${name} - ${U.desc}.`);
        Object.assign(s, { on: false, failed: true, failT: now });
        return false;
      }
    }
    const pid = u === 'ssh' ? 6000 + now % 3000 : U.pid + 1000 + now % 500;
    if (u === 'ssh') { const port = sshdParse(w).vals.port; jlog(w, u, `sshd[${pid}]`, `Server listening on 0.0.0.0 port ${port}.`); jlog(w, u, `sshd[${pid}]`, `Server listening on :: port ${port}.`); }
    sysd(`Started ${name} - ${U.desc}.`);
    Object.assign(s, { on: true, failed: false, since: now, pid, cfg: u === 'ssh' ? sshdParse(w).vals : s.cfg });
    return true;
  }
  function svcStop(w, u, how) {
    const U = UNITS[u], s = svcOf(w, u), name = u + '.service', sysd = m => jlog(w, u, 'systemd[1]', m);
    if (!s.on) return;
    if (how !== 'kill') sysd(`Stopping ${name} - ${U.desc}...`);
    if (u === 'ssh') jlog(w, u, `sshd[${pidOf(w, u)}]`, 'Received signal 15; terminating.');
    sysd(`${name}: Deactivated successfully.`);
    if (how !== 'kill') sysd(`Stopped ${name} - ${U.desc}.`);
    Object.assign(s, { on: false, failed: false, stopT: Date.now() });
  }
  const jobFailed = (io, name) => { io.err(`Job for ${name} failed because the control process exited with error code.`); io.err(`See "systemctl status ${name}" and "journalctl -xeu ${name}" for details.`); };
  function svcStatus(sh, w, u, io) {
    const U = UNITS[u], s = svcOf(w, u), on = !!s.on, failed = !on && !!s.failed, since = s.since || BOOT + 1400;
    io.out([[on ? '●' : failed ? '×' : '○', on ? 'k-ok' : failed ? 'k-err' : ''], [` ${u}.service - ${U.desc}`, '']]);
    io.out(`     Loaded: loaded (${unitFile(u)}; ${s.en ? 'enabled' : 'disabled'}; preset: ${U.preset})`);
    if (on) io.out([['     Active: ', ''], ['active (running)', 'k-ok'], [` since ${sinceStr(since)}; ${ago(since)}`, '']]);
    else if (failed) io.out([['     Active: ', ''], ['failed', 'k-err'], [` (Result: exit-code) since ${sinceStr(s.failT)}; ${ago(s.failT)}`, '']]);
    else io.out(`     Active: inactive (dead)${s.stopT ? ` since ${sinceStr(s.stopT)}; ${ago(s.stopT)}` : ''}`);
    U.docs.forEach((d, i) => io.out((i ? ' '.repeat(13) : '       Docs: ') + d));
    if (u === 'ssh' && (on || failed)) io.out(`    Process: ${on ? pidOf(w, u) - 1 : 4400 + s.failT % 500} ExecStartPre=/usr/sbin/sshd -t (code=exited, status=${failed ? '255/EXCEPTION' : '0/SUCCESS'})`);
    if (on) {
      const pid = pidOf(w, u), cp = u === 'cron' ? capRunning(w) : 0;
      io.out(`   Main PID: ${pid} (${U.exe})`);
      io.out(`      Tasks: ${cp ? 4 : 1} (limit: 4596)`);
      io.out(`     Memory: ${U.mem}`);
      io.out(`        CPU: ${(pid % 900) + 40}ms`);
      io.out(`     CGroup: /system.slice/${u}.service`);
      const procs = [[pid, U.cmd.includes(': ') ? `"${U.cmd}"` : U.cmd]];
      if (cp) procs.push([cp - 2, '/usr/sbin/CRON -f'], [cp - 1, '/bin/sh -c "' + CAP_CMD.replace(/\\%/g, '%') + '"'], [cp, CAP_CMD.replace(/\\%/g, '%')]);
      procs.forEach(([p, c], i) => io.out(`             ${i === procs.length - 1 ? '└' : '├'}─${p} ${c}`));
    }
    const E = journal(w).filter(e => e.u === u).slice(-10);
    if (E.length) { io.out(''); E.forEach(e => io.out(jcls(e) ? [[jline(e), jcls(e)]] : jline(e))); }
    return on ? 0 : 3;
  }
  const VERBS = ['status', 'start', 'stop', 'restart', 'reload', 'try-restart', 'reload-or-restart', 'enable', 'disable', 'is-active', 'is-enabled', 'is-failed', 'list-units', 'list-unit-files', 'daemon-reload', 'mask', 'unmask', 'show', 'cat'];
  def('systemctl', (sh, args, io) => {
    const w = sh.w(), opts = args.filter(a => a.startsWith('-')), words = args.filter(a => !a.startsWith('-'));
    const now = opts.includes('--now'), all = opts.includes('--all') || opts.includes('-a');
    let verb = words[0] || 'list-units';
    if (opts.includes('--failed')) verb = 'list-units';
    if (!VERBS.includes(verb)) { io.err(`Unknown command verb '${verb}'.`); return 1; }
    const names = words.slice(1);
    if (verb === 'list-units') {
      const failedOnly = opts.includes('--failed') || opts.includes('--state=failed');
      const list = Object.keys(UNITS).filter(u => { const s = svcOf(w, u); return failedOnly ? s.failed && !s.on : all || s.on || s.failed; }).sort();
      io.out('  UNIT                         LOAD   ACTIVE   SUB     DESCRIPTION');
      for (const u of list) {
        const s = svcOf(w, u), st = s.on ? 'active   running' : s.failed ? 'failed   failed ' : 'inactive dead   ';
        const row = `${s.failed && !s.on ? '●' : ' '} ${(u + '.service').padEnd(28)} loaded ${st} ${UNITS[u].desc}`;
        io.out(s.failed && !s.on ? [[row, 'k-err']] : row);
      }
      io.out(''); io.out(`${list.length} loaded units listed.${all ? '' : ' Pass --all to see loaded but inactive units, too.'}`);
      return 0;
    }
    if (verb === 'list-unit-files') {
      io.out('UNIT FILE                 STATE    PRESET');
      Object.keys(UNITS).sort().forEach(u => io.out(`${(u + '.service').padEnd(25)} ${(svcOf(w, u).en ? 'enabled' : 'disabled').padEnd(8)} ${UNITS[u].preset}`));
      io.out(''); io.out(`${Object.keys(UNITS).length} unit files listed.`);
      return 0;
    }
    if (verb === 'daemon-reload') { if (!sh.root) { io.err('Failed to reload daemon: Interactive authentication required.'); return 1; } jlog(w, 'systemd', 'systemd[1]', 'Reloading requested from client PID 2290 (\'systemctl\') (unit session-3.scope)...'); return 0; }
    if (verb === 'status' && !names.length) {
      const bad = Object.keys(UNITS).filter(u => svcOf(w, u).failed && !svcOf(w, u).on);
      io.out([['●', bad.length ? 'k-err' : 'k-ok'], [' kali', '']]);
      io.out([['    State: ', ''], [bad.length ? 'degraded' : 'running', bad.length ? 'k-err' : 'k-ok']]);
      io.out('    Units: 312 loaded (incl. loaded aliases)'); io.out('     Jobs: 0 queued'); io.out(`   Failed: ${bad.length} units`);
      io.out(`    Since: ${sinceStr(BOOT)}; ${ago(BOOT)}`); io.out('  systemd: 257.9-1');
      return 0;
    }
    if (!names.length) { io.err(`Too few arguments.`); return 1; }
    let code = 0;
    for (const nm of names) {
      const u = unitOf(nm), name = String(nm).replace(/\.service$/, '') + '.service';
      if (!u) {
        if (['status', 'is-active', 'is-enabled', 'is-failed', 'show', 'cat'].includes(verb)) { if (verb === 'is-active' || verb === 'is-failed') io.out('inactive'); else io.err(`Unit ${name} could not be found.`); code = 4; }
        else { io.err(`Failed to ${verb} ${name}: Unit ${name} not found.`); code = 5; }
        continue;
      }
      const s = svcOf(w, u), id = 'kali:svc:' + u;
      if (verb === 'status') { stamp(w, id, 'read', 'kali'); const c = svcStatus(sh, w, u, io); if (c) code = c; continue; }
      if (verb === 'is-active') { stamp(w, id, 'read', 'kali'); io.out(s.on ? 'active' : s.failed ? 'failed' : 'inactive'); if (!s.on) code = 3; continue; }
      if (verb === 'is-failed') { stamp(w, id, 'read', 'kali'); io.out(s.on ? 'active' : s.failed ? 'failed' : 'inactive'); if (!s.failed || s.on) code = 1; continue; }
      if (verb === 'is-enabled') { stamp(w, id, 'read', 'kali'); io.out(s.en ? 'enabled' : 'disabled'); if (!s.en) code = 1; continue; }
      if (verb === 'cat') { stamp(w, id, 'read', 'kali'); io.out(`# ${unitFile(u)}`); io.out('[Unit]'); io.out(`Description=${UNITS[u].desc}`); io.out('After=network.target'); io.out(''); io.out('[Service]'); if (u === 'ssh') { io.out('EnvironmentFile=-/etc/default/ssh'); io.out('ExecStartPre=/usr/sbin/sshd -t'); io.out('ExecStart=/usr/sbin/sshd -D $SSHD_OPTS'); io.out('ExecReload=/usr/sbin/sshd -t'); io.out('ExecReload=/bin/kill -HUP $MAINPID'); } else io.out(`ExecStart=${UNITS[u].cmd.replace(/^sshd: /, '')}`); io.out('Restart=on-failure'); io.out(''); io.out('[Install]'); io.out('WantedBy=multi-user.target'); continue; }
      if (verb === 'show') { stamp(w, id, 'read', 'kali'); io.out(`Id=${u}.service`); io.out(`ActiveState=${s.on ? 'active' : s.failed ? 'failed' : 'inactive'}`); io.out(`SubState=${s.on ? 'running' : s.failed ? 'failed' : 'dead'}`); io.out(`UnitFileState=${s.en ? 'enabled' : 'disabled'}`); io.out(`MainPID=${s.on ? pidOf(w, u) : 0}`); continue; }
      // Everything below changes a service, so it needs root.
      if (!sh.root) { io.err(`Failed to ${verb} ${name}: Interactive authentication required.`); io.out([[`(Changing a service needs root: sudo systemctl ${verb} ${u})`, 'k-dim']]); code = 1; continue; }
      if (verb === 'mask' || verb === 'unmask') { io.out([['(Kiwi: masking a service stops it from ever starting, even by hand. Not on the training VM!)', 'k-dim']]); code = 1; continue; }
      if (verb === 'enable' || verb === 'disable') {
        const on = verb === 'enable';
        if (u === 'ssh' || u === 'cron') { io.err(`Synchronizing state of ${u}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.`); io.err(`Executing: /usr/lib/systemd/systemd-sysv-install ${verb} ${u}`); }
        if (on && !s.en) io.err(`Created symlink '/etc/systemd/system/multi-user.target.wants/${u}.service' → '${unitFile(u)}'.`);
        if (!on && s.en) io.err(`Removed '/etc/systemd/system/multi-user.target.wants/${u}.service'.`);
        s.en = on; stamp(w, id, verb, 'kali');
        if (now) { if (on && !s.on && !svcStart(w, u)) { jobFailed(io, name); code = 1; } if (!on) svcStop(w, u); stamp(w, id, on ? 'start' : 'stop', 'kali'); }
        sh.changed(); continue;
      }
      if (verb === 'start') { if (!s.on && !svcStart(w, u)) { jobFailed(io, name); code = 1; } stamp(w, id, 'start', 'kali'); sh.changed(); continue; }
      if (verb === 'stop') { svcStop(w, u); stamp(w, id, 'stop', 'kali'); sh.changed(); continue; }
      if (verb === 'restart' || verb === 'try-restart' || (verb === 'reload-or-restart' && !s.on)) {
        if (verb === 'try-restart' && !s.on) continue;
        svcStop(w, u); if (!svcStart(w, u)) { jobFailed(io, name); code = 1; }
        stamp(w, id, 'restart', 'kali'); sh.changed(); continue;
      }
      if (verb === 'reload' || verb === 'reload-or-restart') {
        if (!s.on) { io.err(`Failed to reload ${name}: Unit ${name} is not active.`); code = 1; continue; }
        const sysd = m => jlog(w, u, 'systemd[1]', m);
        sysd(`Reloading ${name} - ${UNITS[u].desc}...`);
        // ssh tests the config before it reloads (ExecReload=/usr/sbin/sshd -t). A broken config is refused, and the old one keeps running.
        const chk = u === 'ssh' ? sshdParse(w) : { errs: [] };
        if (chk.errs.length) { chk.errs.forEach(e => jlog(w, u, `sshd[${4400 + Date.now() % 500}]`, e)); sysd(`${name}: Control process exited, code=exited, status=255/EXCEPTION`); sysd(`Reload failed for ${name} - ${UNITS[u].desc}.`); jobFailed(io, name); code = 1; stamp(w, id, 'reload', 'kali'); continue; }
        if (u === 'ssh') { jlog(w, u, `sshd[${pidOf(w, u)}]`, 'Received SIGHUP; restarting.'); jlog(w, u, `sshd[${pidOf(w, u)}]`, `Server listening on 0.0.0.0 port ${chk.vals.port}.`); jlog(w, u, `sshd[${pidOf(w, u)}]`, `Server listening on :: port ${chk.vals.port}.`); s.cfg = chk.vals; }
        sysd(`Reloaded ${name} - ${UNITS[u].desc}.`);
        stamp(w, id, 'reload', 'kali'); sh.changed(); continue;
      }
    }
    return code;
  });
  def('service', (sh, args, io) => {
    const w = sh.w();
    if (args[0] === '--status-all') { Object.keys(UNITS).sort().forEach(u => io.out(` [ ${svcOn(w, u) ? '+' : '-'} ]  ${u}`)); return 0; }
    if (args.length < 2) { io.err('Usage: service < option > | --status-all | [ service_name [ command | --full-restart ] ]'); return 1; }
    return CMDS.systemctl(sh, [args[1] === '--full-restart' ? 'restart' : args[1], args[0]], io, 'systemctl');
  });

  // journalctl: the system log. Kali's user is in the adm group, so it may read everything.
  def('journalctl', async (sh, args, io) => {
    const w = sh.w(); const { flags } = splitFlags(args, 'un');
    let unit = null;
    if (flags.u) { const u = String(flags.u).replace(/\.service$/, ''); unit = u === 'kernel' ? 'kernel' : unitOf(u) || '?' + u; }
    const pick = () => { let E = journal(w); if (flags.k || flags.dmesg) E = E.filter(e => e.u === 'kernel'); if (flags.b || flags.boot) E = E.filter(e => e.t >= BOOT); if (unit) E = E.filter(e => e.u === unit); return E; };
    let E = pick();
    stamp(w, 'kali:journal:' + (flags.k ? 'kernel' : unit ? unit.replace(/^\?/, '') : 'all'), 'read', 'kali');
    const n = flags.n != null && flags.n !== true ? parseInt(flags.n, 10) : flags.e ? 1000 : flags.f ? 10 : null;
    if (n != null && !isNaN(n)) E = E.slice(-n);
    if (flags.r || flags.reverse) E = E.slice().reverse();
    if (!E.length) { io.out('-- No entries --'); if (!flags.f) return 0; }
    E.forEach(e => io.out(jcls(e) ? [[jline(e), jcls(e)]] : jline(e)));
    if (!flags.f || sh.o.fast) return 0;
    // -f: keep watching for new lines until Ctrl+C.
    let last = E.length ? Math.max(...E.map(e => e.t)) : Date.now();
    while (await sleepMs(sh, 1000)) {
      sh.w(); const fresh = pick().filter(e => e.t > last);
      fresh.forEach(e => io.out(jcls(e) ? [[jline(e), jcls(e)]] : jline(e)));
      if (fresh.length) last = Math.max(...fresh.map(e => e.t));
    }
    if (sh.intr) io.out('^C');
    sh.intr = false;
    return 0;
  });

  // sshd -t: test the SSH server's config. It reads the host keys too, and only root may.
  const SSHD_ORDER = ['port', 'addressfamily', 'listenaddress', 'logingracetime', 'permitrootlogin', 'strictmodes', 'maxauthtries', 'maxsessions', 'pubkeyauthentication', 'authorizedkeysfile', 'passwordauthentication', 'permitemptypasswords', 'kbdinteractiveauthentication', 'usepam', 'x11forwarding', 'printmotd'];
  def('sshd', (sh, args, io) => {
    const w = sh.w(); const { flags } = splitFlags(args, 'f');
    const note = io.note || io.err;
    if (!flags.t && !flags.T) { io.err('sshd re-exec requires execution with an absolute path'); note('(systemd runs the SSH server. Test the config with: sudo sshd -t. Start the server with: sudo systemctl start ssh)'); return 1; }
    stamp(w, 'kali:sshd', 'read', 'kali', flags.T ? '-T' : '-t');
    const r = sshdParse(w);
    r.errs.forEach(e => io.err(e));
    if (r.errs.length) return 255;
    if (!sh.root) { io.err('sshd: no hostkeys available -- exiting.'); note('(sshd has to read the host keys in /etc/ssh, and only root may. Try: sudo sshd -t)'); return 1; }
    if (flags.T) {
      const v = r.vals, keys = SSHD_ORDER.concat(Object.keys(r.set).filter(k => !SSHD_ORDER.includes(k) && k !== 'include').sort());
      for (const k of keys) {
        if (k === 'listenaddress') { io.out(`listenaddress [::]:${v.port}`); io.out(`listenaddress 0.0.0.0:${v.port}`); continue; }
        if (v[k] == null) continue;
        // sshd -T still prints the old name for prohibit-password.
        io.out(`${k} ${k === 'permitrootlogin' && v[k] === 'prohibit-password' ? 'without-password' : v[k]}`);
      }
      return 0;
    }
    note('(No news is good news: sshd -t prints nothing when the config is fine.)');
    return 0;
  });
  def('ssh-keygen', (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args, 'fEtCb');
    if (!flags.l) { io.err('(Kiwi: your key pair is already in ~/.ssh. To see a key\'s fingerprint: ssh-keygen -l -f FILE)'); return 1; }
    const f = flags.f || rest[0];
    if (!f || f === true) { io.err('ssh-keygen: give it a file, like: ssh-keygen -l -f ~/.ssh/authorized_keys'); return 1; }
    const p = resolve(sh.cwd, f), n = nodeAt(w, p);
    if (!n || n.d) { io.err(`ssh-keygen: ${f}: ${n ? 'Is a directory' : 'No such file or directory'}`); return 255; }
    if (!canRead(sh, w, p, n)) { io.err(`ssh-keygen: ${f}: Permission denied`); return 255; }
    stamp(w, 'kali:file:' + p, 'read', 'kali', 'ssh-keygen');
    let lines = (linesOf(w, n) || []).map(l => l.trim()).filter(l => l && !l.startsWith('#') && /(^|\s)(ssh-|ecdsa-)/.test(l));
    // A private key: ssh-keygen shows the fingerprint of its public half.
    if (!lines.length && /BEGIN OPENSSH PRIVATE KEY/.test(textOf(w, n) || '')) { const pub = nodeAt(w, p + '.pub'); lines = pub ? (linesOf(w, pub) || []).filter(Boolean) : []; }
    if (!lines.length) { io.err(`${f} is not a public key file.`); return 255; }
    for (const l of lines) { const k = l.slice(l.search(/(ssh-|ecdsa-)/)), parts = k.split(/\s+/); io.out(`256 ${fingerprint(k)} ${parts.slice(2).join(' ') || 'no comment'} (ED25519)`); }
    return 0;
  });

  // tee: save what's piped in to a file AND print it. sudo tee can write where > can't.
  def('tee', (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args);
    const lines = io.stdin || [], text = lines.length ? lines.join('\n') + '\n' : '';
    let code = 0;
    for (const a of rest) {
      const p = resolve(sh.cwd, a), n = nodeAt(w, p);
      if (p === '/dev/null') continue;
      if (n && n.d) { io.err(`tee: ${a}: Is a directory`); code = 1; continue; }
      if (!nodeAt(w, parentOf(p))) { io.err(`tee: ${a}: No such file or directory`); code = 1; continue; }
      if (!canW(sh, w, p)) { io.err(`tee: ${a}: Permission denied`); code = 1; continue; }
      if (text && noSpace(sh, w)) { io.err(`tee: ${a}: No space left on device`); code = 1; continue; }
      const old = flags.a && n ? (textOf(w, n) || '') : '';
      const base = Object.assign({}, n || {}); delete base.gen; delete base.sys; delete base.bin; delete base.pcap;
      putFile(w, p, Object.assign(base, n ? {} : mine(sh, p), { c: old + (old && !old.endsWith('\n') ? '\n' : '') + text }));
      sh.changed();
    }
    lines.forEach(l => io.out(l));
    return code;
  });

  // sed: s/OLD/NEW/g, /PATTERN/d, 3d, -n '/x/p', and -i to change the file. Patterns are basic regular expressions (-E for extended).
  function bre(s, ere) {
    if (ere) return s;
    let o = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\' && i + 1 < s.length) { const d = s[++i]; o += '(){}+?|'.includes(d) ? d : d === '<' || d === '>' ? '\\b' : '\\' + d; continue; }
      o += '(){}+?|'.includes(c) ? '\\' + c : c;
    }
    return o;
  }
  function sedParse(s, ere) {
    const cmds = []; let i = 0;
    const fail = m => { throw new Error(`-e expression #1, char ${i}: ${m}`); };
    const readTo = (d, what) => { let r = ''; while (i < s.length && s[i] !== d) { if (s[i] === '\\' && s[i + 1] === d) { r += d; i += 2; continue; } if (s[i] === '\\' && i + 1 < s.length) { r += s[i] + s[i + 1]; i += 2; continue; } r += s[i++]; } if (s[i] !== d) fail(what); i++; return r; };
    const POSIX = { space: '\\s', digit: '\\d', alpha: 'a-zA-Z', alnum: 'a-zA-Z0-9', upper: 'A-Z', lower: 'a-z', blank: ' \\t' };
    const rx = (src, fl) => { try { return new RegExp(bre(src, ere).replace(/\[:(space|digit|alpha|alnum|upper|lower|blank):\]/g, (m, k) => POSIX[k]), fl); } catch (e) { return fail('Invalid regular expression'); } };
    const addr = () => {
      if (/\d/.test(s[i] || '')) { let n = ''; while (/\d/.test(s[i] || '')) n += s[i++]; return { line: +n }; }
      if (s[i] === '$') { i++; return { last: true }; }
      if (s[i] === '/') { i++; return { re: rx(readTo('/', 'unterminated address regex'), '') }; }
      return null;
    };
    while (i < s.length) {
      while (/[\s;]/.test(s[i] || '')) i++;
      if (i >= s.length) break;
      const c = { a1: addr(), a2: null, neg: false };
      if (c.a1 && s[i] === ',') { i++; c.a2 = addr(); if (!c.a2) fail('unexpected `,\''); }
      while (s[i] === ' ') i++;
      if (s[i] === '!') { c.neg = true; i++; }
      const op = s[i++];
      if (op === 'd' || op === 'p' || op === 'q') c.op = op;
      else if (op === 's') {
        const d = s[i++]; if (!d || /[\s\\\n]/.test(d)) fail('unterminated `s\' command');
        const pat = readTo(d, 'unterminated `s\' command'), rep = readTo(d, 'unterminated `s\' command');
        let fl = ''; while (/[gIip]/.test(s[i] || '')) fl += s[i++];
        c.op = 's'; c.re = rx(pat, (fl.includes('g') ? 'g' : '') + (/[Ii]/.test(fl) ? 'i' : '')); c.print = fl.includes('p');
        c.rep = rep.replace(/\\(\d)|\\&|\\n|\\\\|&|\$/g, (m, n) => (n ? '$' + n : m === '\\&' ? '&' : m === '\\n' ? '\n' : m === '\\\\' ? '\\' : m === '&' ? '$&' : '$$'));
      } else fail(op ? `unknown command: \`${op}'` : 'missing command');
      while (s[i] === ' ') i++;
      if (i < s.length && !/[;\n}]/.test(s[i])) fail('extra characters after command');
      cmds.push(c);
    }
    return cmds;
  }
  function sedRun(cmds, lines, quiet) {
    const out = [], N = lines.length, on = cmds.map(() => false);
    for (let li = 0; li < N; li++) {
      let l = lines[li], del = false;
      const hit = a => (a.line != null ? li + 1 === a.line : a.last ? li === N - 1 : a.re.test(l));
      for (let ci = 0; ci < cmds.length; ci++) {
        const c = cmds[ci]; let m;
        if (!c.a1) m = true;
        else if (!c.a2) m = hit(c.a1);
        else if (!on[ci]) { m = hit(c.a1); if (m) on[ci] = !(c.a2.line != null && c.a2.line <= li + 1); }
        else { m = true; if (hit(c.a2)) on[ci] = false; }
        if (c.neg) m = !m;
        if (!m) continue;
        if (c.op === 'd') { del = true; break; }
        if (c.op === 'p') out.push(l);
        if (c.op === 'q') { if (!quiet) out.push(l); return out; }
        if (c.op === 's') { c.re.lastIndex = 0; if (c.re.test(l)) { c.re.lastIndex = 0; l = l.replace(c.re, c.rep); if (c.print) out.push(l); } }
      }
      if (!del && !quiet) out.push(l);
    }
    return out.flatMap(l => l.split('\n'));
  }
  def('sed', (sh, args, io) => {
    const w = sh.w();
    let quiet = false, inplace = false, suffix = '', ere = false; const scripts = [], files = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-e' || a === '--expression') { scripts.push(args[++i] || ''); continue; }
      if (a === '-n' || a === '--quiet' || a === '--silent') { quiet = true; continue; }
      if (a === '-E' || a === '-r' || a === '--regexp-extended') { ere = true; continue; }
      if (/^--in-place/.test(a)) { inplace = true; suffix = a.split('=')[1] || ''; continue; }
      if (/^-[nEr]*i/.test(a)) { inplace = true; const m = a.match(/^-([nEr]*)i(.*)$/); if (m[1].includes('n')) quiet = true; if (/[Er]/.test(m[1])) ere = true; suffix = m[2]; continue; }
      if (/^-[nEr]+$/.test(a)) { if (a.includes('n')) quiet = true; if (/[Er]/.test(a)) ere = true; continue; }
      if (!scripts.length) scripts.push(a); else files.push(a);
    }
    if (!scripts.length) { io.err('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...'); return 1; }
    let cmds; try { cmds = sedParse(scripts.join('\n'), ere); } catch (e) { io.err('sed: ' + e.message); return 1; }
    if (!inplace) { const srcs = inputLines(sh, io, 'sed', files); sedRun(cmds, srcs.flatMap(s => s.lines), quiet).forEach(l => io.out(l)); return srcs.length || io.stdin ? 0 : 2; }
    if (!files.length) { io.err('sed: no input files'); return 1; }
    let code = 0;
    for (const f of files) {
      const p = resolve(sh.cwd, f), n = nodeAt(w, p), dir = parentOf(p);
      if (!n) { io.err(`sed: can't read ${f}: No such file or directory`); code = 2; continue; }
      if (n.d || n.bin) { io.err(`sed: couldn't edit ${f}: not a regular file`); code = 4; continue; }
      if (!canRead(sh, w, p, n)) { io.err(`sed: can't read ${f}: Permission denied`); code = 2; continue; }
      // sed -i writes a new copy next to the file, then swaps it in. That needs write permission on the folder.
      if (!canW(sh, w, (dir === '/' ? '' : dir) + '/sedQ1x2Zk')) { io.err(`sed: couldn't open temporary file ${dir === '/' ? '' : dir}/sedQ1x2Zk: Permission denied`); code = 4; continue; }
      if (noSpace(sh, w)) { io.err(`sed: couldn't open temporary file ${dir === '/' ? '' : dir}/sedQ1x2Zk: No space left on device`); code = 4; continue; }
      stamp(w, 'kali:file:' + p, 'read', 'kali', 'sed');
      const before = textOf(w, n), out = sedRun(cmds, linesOf(w, n) || [], quiet), text = out.length ? out.join('\n') + '\n' : '';
      if (text === before) continue;
      if (suffix) { const bk = suffix.includes('*') ? dir + '/' + suffix.replace(/\*/g, baseOf(p)) : p + suffix; putFile(w, bk, Object.assign({}, n, { c: before, gen: undefined, sys: undefined })); delete w.kali.fs[bk].gen; delete w.kali.fs[bk].sys; }
      const base = Object.assign({}, n); delete base.gen; delete base.sys;
      putFile(w, p, Object.assign(base, { c: text })); sh.changed();
    }
    return code;
  });

  // CompTIA Linux+ unlocks the admin tools (PERKS('linuxadmin')). Without the game around (tests), they're on.
  const ADMIN = ['df', 'du', 'crontab', 'systemctl', 'service', 'journalctl', 'sshd', 'chown', 'kill', 'pkill', 'killall'];
  const hasAdmin = () => !window.PERKS || window.PERKS('linuxadmin');
  // ---- processes ----
  const DESK =[['kali', 1180, 'xfce4-session'], ['kali', 1312, 'xfce4-panel'], ['kali', 1388, 'qterminal'], ['kali', 2211, '/usr/bin/zsh']];
  function procs(w) {
    const P = [{ user: 'root', pid: 1, name: 'systemd', cmd: '/sbin/init splash' }];
    for (const u of Object.keys(UNITS)) if (svcOn(w, u)) P.push({ user: u === 'postgresql' ? 'postgres' : 'root', pid: pidOf(w, u), name: UNITS[u].exe, cmd: UNITS[u].cmd, unit: u });
    const cp = capRunning(w);
    if (cp) P.push({ user: 'root', pid: cp - 2, name: 'cron', cmd: '/usr/sbin/CRON -f' }, { user: 'root', pid: cp - 1, name: 'sh', cmd: '/bin/sh -c ' + CAP_CMD.replace(/\\%/g, '%') }, { user: 'tcpdump', pid: cp, name: 'tcpdump', cmd: CAP_CMD.replace(/\\%/g, '%'), cap: true });
    DESK.forEach(([user, pid, cmd]) => P.push({ user, pid, name: baseOf(cmd.split(' ')[0]), cmd, desk: true }));
    return P.sort((a, b) => a.pid - b.pid);
  }
  const SIGS = { HUP: 1, INT: 2, QUIT: 3, KILL: 9, USR1: 10, TERM: 15, CONT: 18, STOP: 19 };
  // What a signal does. TERM: the program stops cleanly. KILL (-9): it dies, and systemd restarts a service (Restart=on-failure). HUP: re-read the config.
  function signal(sh, w, pr, sig) {
    if (pr.desk) return 'desk';
    if (!sh.root && pr.user !== 'kali') return 'perm';
    if (pr.cap) { w.kali.cap.killed = Math.floor(Date.now() / MIN); return null; }
    if (!pr.unit) return pr.pid === 1 ? 'desk' : null;
    const u = pr.unit, s = svcOf(w, u), name = u + '.service', sysd = m => jlog(w, u, 'systemd[1]', m);
    if (sig === 1) {
      if (u === 'ssh') {
        const r = sshdParse(w);
        jlog(w, u, `sshd[${pr.pid}]`, 'Received SIGHUP; restarting.');
        if (r.errs.length) { r.errs.forEach(e => jlog(w, u, `sshd[${pr.pid}]`, e)); sysd(`${name}: Main process exited, code=exited, status=255/EXCEPTION`); sysd(`${name}: Failed with result 'exit-code'.`); Object.assign(s, { on: false, failed: true, failT: Date.now() }); }
        else s.cfg = r.vals;
      }
      stamp(w, 'kali:svc:' + u, 'kill', 'kali', 'HUP'); return null;
    }
    if (sig === 18 || sig === 19) return null;
    if (sig === 9) {
      sysd(`${name}: Main process exited, code=killed, status=9/KILL`); sysd(`${name}: Failed with result 'signal'.`);
      Object.assign(s, { on: false, failed: true, failT: Date.now() });
      sysd(`${name}: Scheduled restart job, restart counter is at 1.`);
      svcStart(w, u);
    } else svcStop(w, u, 'kill');
    stamp(w, 'kali:svc:' + u, 'kill', 'kali', String(sig)); sh.changed();
    return null;
  }
  def('kill pkill killall', (sh, args, io, cmd) => {
    const w = sh.w(); let sig = 15, full = false; const rest = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-l' && cmd === 'kill') { io.out(' 1) SIGHUP   2) SIGINT   3) SIGQUIT  9) SIGKILL  10) SIGUSR1  15) SIGTERM  18) SIGCONT  19) SIGSTOP'); return 0; }
      if (a === '-f' && cmd === 'pkill') { full = true; continue; }
      if (a === '-s' || a === '--signal') { const v = String(args[++i] || '').toUpperCase().replace(/^SIG/, ''); sig = /^\d+$/.test(v) ? +v : SIGS[v]; if (sig == null) { io.err(`${cmd}: unknown signal: ${args[i]}`); return 1; } continue; }
      const m = a.match(/^-(\d+|[A-Za-z0-9]+)$/);
      if (m) { const v = m[1].toUpperCase().replace(/^SIG/, ''); sig = /^\d+$/.test(v) ? +v : SIGS[v]; if (sig == null) { io.err(`${cmd}: unknown signal: ${a.slice(1)}`); return 1; } continue; }
      rest.push(a);
    }
    if (!rest.length) { io.err(cmd === 'kill' ? 'kill: not enough arguments' : cmd === 'pkill' ? 'pkill: no matching criteria specified' : 'Usage: killall [OPTION]... NAME...'); return cmd === 'pkill' ? 2 : 1; }
    const P = procs(w); let code = 0;
    const deskNote = () => io.out([['(Kiwi: that one keeps your desktop and this terminal running. Type exit to close the terminal instead.)', 'k-dim']]);
    if (cmd === 'kill') {
      for (const a of rest) {
        if (!/^\d+$/.test(a)) { io.err(`kill: illegal pid: ${a}`); code = 1; continue; }
        const pr = P.find(x => x.pid === +a);
        if (!pr) { io.err(`kill: kill ${a} failed: no such process`); code = 1; continue; }
        const r = signal(sh, w, pr, sig);
        if (r === 'perm') { io.err(`kill: kill ${a} failed: operation not permitted`); code = 1; }
        if (r === 'desk') { deskNote(); code = 1; }
      }
      return code;
    }
    for (const a of rest) {
      const hits = cmd === 'killall' ? P.filter(x => x.name === a) : (() => { let re; try { re = new RegExp(a); } catch (e) { re = /^$/; } return P.filter(x => re.test(full ? x.cmd : x.name)); })();
      if (!hits.length) { if (cmd === 'killall') io.err(`${a}: no process found`); code = 1; continue; }
      for (const pr of hits) {
        const r = signal(sh, w, pr, sig);
        if (r === 'perm') { io.err(cmd === 'pkill' ? `pkill: killing pid ${pr.pid} failed: Operation not permitted` : `${pr.name}(${pr.pid}): Operation not permitted`); code = 1; }
        if (r === 'desk') { deskNote(); code = 1; }
      }
    }
    return code;
  });
  def('ps', (sh, args, io) => {
    const w = sh.w(), long = args.some(a => /a|u|x|e/.test(a)), me = 2290 + sh.hist.length;
    if (!long) { io.out('    PID TTY          TIME CMD'); io.out('   2211 pts/0    00:00:00 zsh'); io.out(`   ${me} pts/0    00:00:00 ps`); return 0; }
    io.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND');
    const rows = procs(w).map(p => [p.user, p.pid, p.cmd, p.cap ? '1.8' : '0.0']).concat([[sh.root ? 'root' : 'kali', me, 'ps ' + args.join(' '), '0.0']]);
    rows.forEach(([u, pid, c, cpu]) => io.out(`${u.padEnd(10)} ${String(pid).padStart(5)}  ${cpu.padStart(3)}  0.4  ${String(18000 + pid * 7 % 90000).padStart(6)} ${String(9000 + pid * 3 % 9000).padStart(5)} ?        ${pid === me ? 'R+' : 'Ss'}   ${pid > 20000 ? new Date().toTimeString().slice(0, 5) : '09:12'}   0:00 ${c}`));
    return 0;
  });

  // ss / netstat: which ports this VM listens on. Only root sees which program owns root's sockets.
  const PORTNAMES = { 22: 'ssh', 68: 'bootpc', 80: 'http', 631: 'ipp', 5432: 'postgresql' };
  function listeners(w) {
    const L = [], add = (p, st, q, la, lp, pa, pp, exe, pid, fd) => L.push({ p, st, q, la, lp, pa, pp, exe, pid, fd });
    if (svcOn(w, 'ssh')) { const port = String(((svcOf(w, 'ssh').cfg) || SSHD_DEF).port || '22'), pid = pidOf(w, 'ssh'); add('tcp', 'LISTEN', 128, '0.0.0.0', port, '0.0.0.0', '*', 'sshd', pid, 6); add('tcp', 'LISTEN', 128, '[::]', port, '[::]', '*', 'sshd', pid, 7); }
    add('tcp', 'LISTEN', 4096, '127.0.0.1', '631', '0.0.0.0', '*', 'cupsd', 802, 7);
    if (svcOn(w, 'apache2')) add('tcp', 'LISTEN', 511, '*', '80', '*', '*', 'apache2', pidOf(w, 'apache2'), 4);
    if (svcOn(w, 'postgresql')) add('tcp', 'LISTEN', 200, '127.0.0.1', '5432', '0.0.0.0', '*', 'postgres', pidOf(w, 'postgresql'), 6);
    if (svcOn(w, 'NetworkManager')) add('udp', 'UNCONN', 0, '0.0.0.0', '68', '0.0.0.0', '*', 'NetworkManager', pidOf(w, 'NetworkManager'), 25);
    return L;
  }
  def('ss netstat', (sh, args, io, cmd) => {
    const w = sh.w(), fl = args.filter(a => /^-[a-z]+$/i.test(a)).join('').replace(/-/g, '');
    let t = fl.includes('t'), u = fl.includes('u'); if (!t && !u) t = u = true;
    const lis = fl.includes('l'), all = fl.includes('a'), num = fl.includes('n'), pp = fl.includes('p');
    stamp(w, 'kali:ss', 'read', 'kali', args.join(' '));
    const L = lis || all ? listeners(w).filter(x => (x.p === 'tcp' ? t : u)) : [];
    const port = p => (num || !PORTNAMES[p] ? p : PORTNAMES[p]);
    if (cmd === 'ss') {
      const net = t && u;
      io.out((net ? 'Netid ' : '') + 'State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess');
      for (const x of L) io.out((net ? x.p.padEnd(5) + ' ' : '') + `${x.st.padEnd(6)} ${'0'.padEnd(6)} ${String(x.q).padEnd(6)} ${x.la.padStart(13)}:${port(x.lp).padEnd(4)} ${x.pa.padStart(12)}:${x.pp.padEnd(4)}${pp && sh.root ? `users:(("${x.exe}",pid=${x.pid},fd=${x.fd}))` : ''}`);
      return 0;
    }
    if (pp && !sh.root) io.err('(Not all processes could be identified, non-owned process info\n will not be shown, you would have to be root to see it all.)');
    io.out(`Active Internet connections (${lis ? 'only servers' : all ? 'servers and established' : 'w/o servers'})`);
    io.out('Proto Recv-Q Send-Q Local Address           Foreign Address         State      ' + (pp ? ' PID/Program name' : ''));
    for (const x of L) {
      const v6 = x.la.startsWith('['), la = v6 ? ':::' + port(x.lp) : `${x.la === '*' ? '0.0.0.0' : x.la}:${port(x.lp)}`, pa = v6 ? ':::*' : '0.0.0.0:*';
      io.out(`${(x.p + (v6 ? '6' : '')).padEnd(5)}      0      0 ${la.padEnd(23)} ${pa.padEnd(23)} ${(x.st === 'LISTEN' ? 'LISTEN' : '').padEnd(11)}${pp ? (sh.root ? `${x.pid}/${x.exe}` : '-') : ''}`);
    }
    return 0;
  });
  def('sudo', async (sh, args, io) => {
    if (!args.length || args[0] === '-h') { io.err('usage: sudo COMMAND'); return 1; }
    if (['su', '-i', '-s', 'bash', 'zsh', 'sh'].includes(args[0])) { io.err('Kiwi says: on the training VM, stay as kali and put sudo in front of the ONE command that needs it. Hoo!'); return 1; }
    if (!sh.sudoSeen) { sh.sudoSeen = true; io.out([['(Kiwi set up this training VM so sudo doesn\'t ask for a password. Root can do anything, so use it only when a command needs it.)', 'k-dim']]); }
    // sudo writes every command it runs to the auth log.
    const w = sh.w(), pid = 7000 + Date.now() % 2000, exe = args[0].startsWith('/') ? args[0] : (['sshd'].includes(args[0]) ? '/usr/sbin/' : '/usr/bin/') + args[0];
    jlog(w, 'sudo', `sudo[${pid}]`, `    kali : TTY=pts/0 ; PWD=${sh.cwd} ; USER=root ; COMMAND=${[exe].concat(args.slice(1)).join(' ')}`, true);
    jlog(w, 'sudo', `sudo[${pid}]`, 'pam_unix(sudo:session): session opened for user root(uid=0) by kali(uid=1000)', true);
    const r = await sh.exec(args, io, true);
    jlog(w, 'sudo', `sudo[${pid}]`, 'pam_unix(sudo:session): session closed for user root', true);
    return r;
  });
  def('apt apt-get', async (sh, args, io, cmd) => {
    const sub = args.find(a => !a.startsWith('-'));
    if (!sub) { io.out(`${cmd} 3.0.3 (amd64)`); io.out('Usage: apt [options] command'); return 0; }
    if (!sh.root && ['update', 'upgrade', 'install', 'remove', 'full-upgrade'].includes(sub)) { io.err('Error: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)'); io.err('Error: Unable to lock directory /var/lib/apt/lists/'); io.out([['(Installing software needs root. Try: sudo apt update)', 'k-dim']]); return 100; }
    if (sub === 'update') { for (const l of ['Get:1 http://http.kali.org/kali kali-rolling InRelease [34.0 kB]', 'Get:2 http://http.kali.org/kali kali-rolling/main amd64 Packages [20.9 MB]', 'Fetched 20.9 MB in 3s (6,912 kB/s)']) { if (!(await sleepMs(sh, 500))) return 130; io.out(l); } io.out('All packages are up to date.'); return 0; }
    if (sub === 'upgrade' || sub === 'full-upgrade') { io.out('Summary:'); io.out('  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0'); return 0; }
    if (sub === 'install') { io.out([['(Kiwi froze the software list on this training VM so every lesson works the same. Everything you need is already here: type help.)', 'k-dim']]); return 0; }
    io.out(`${cmd}: nothing to do`); return 0;
  });
  // ---- network ----
  def('ip', (sh, args, io) => {
    const w = sh.w(); const sub = args[0] || '';
    if (/^(a|addr|address)$/.test(sub) || !sub) {
      stamp(w, 'kali:ip', 'read');
      io.out('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000');
      io.out('    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00'); io.out('    inet 127.0.0.1/8 scope host lo'); io.out('       valid_lft forever preferred_lft forever');
      io.out('2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP group default qlen 1000');
      io.out('    link/ether 00:15:5d:0a:00:50 brd ff:ff:ff:ff:ff:ff');
      io.out([['    inet ', ''], [ME + '/24', 'k-hit'], [' brd 10.0.0.255 scope global noprefixroute eth0', '']]);
      io.out('       valid_lft forever preferred_lft forever');
      return 0;
    }
    if (/^(r|route)$/.test(sub)) { io.out(`10.0.0.0/24 dev eth0 proto kernel scope link src ${ME} metric 100`); io.out([['(No "default via" line: Kiwi kept this VM off the internet. It can only reach the office network.)', 'k-dim']]); return 0; }
    if (/^(n|neigh|neighbor)$/.test(sub)) { for (const h of hosts(w).filter(h => !h.self && answers(h) && sh.seen.has(h.ip))) io.out(`${h.ip} dev eth0 lladdr ${lc(h.mac)} REACHABLE`); return 0; }
    if (/^(l|link)$/.test(sub)) { io.out('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN'); io.out('2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP'); io.out('    link/ether 00:15:5d:0a:00:50 brd ff:ff:ff:ff:ff:ff'); return 0; }
    io.err(`Object "${sub}" is unknown, try "ip help".`); return 1;
  });
  def('ifconfig', (sh, args, io) => {
    stamp(sh.w(), 'kali:ip', 'read');
    ['eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500', `        inet ${ME}  netmask 255.255.255.0  broadcast 10.0.0.255`, '        ether 00:15:5d:0a:00:50  txqueuelen 1000  (Ethernet)', '',
      'lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536', '        inet 127.0.0.1  netmask 255.0.0.0', '        loop  txqueuelen 1000  (Local Loopback)'].forEach(l => io.out(l));
    return 0;
  });
  def('ping', async (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args, 'cWiw');
    const target = rest[0];
    if (!target) { io.err('ping: usage error: Destination address required'); return 1; }
    const ip = dnsA(w, target);
    if (!ip) { io.err(`ping: ${target}: Name or service not known`); return 2; }
    const count = flags.c ? Math.max(1, parseInt(flags.c, 10) || 1) : 0;
    const local = ip === '127.0.0.1' || ip === ME;
    if (!local && !inNet(ip)) { stamp(w, 'kali:ping:' + ip, 'read', 'kali', 'fail'); io.err('ping: connect: Network is unreachable'); io.out([['(This training VM is only connected to the office network, 10.0.0.0/24.)', 'k-dim']]); return 2; }
    const h = local ? { ttl: 64, self: true } : hostAt(w, ip), ok = local || answers(h);
    io.out(`PING ${target === ip ? ip : target} (${ip}) 56(84) bytes of data.`);
    if (!count) io.out([['(ping keeps going until you press Ctrl+C. Next time try: ping -c 4 ' + target + ')', 'k-dim']]);
    let sent = 0, got = 0; const times = [];
    const max = count || 60;
    while (sent < max) {
      if (sent && !(await sleepMs(sh, 1000))) break;
      sent++;
      if (ok) { const t = local ? 0.03 + Math.random() * 0.02 : 0.25 + Math.random() * 0.6; times.push(t); got++; io.out(`64 bytes from ${ip}: icmp_seq=${sent} ttl=${h.ttl} time=${t.toFixed(3)} ms`); sh.seen.add(ip); }
      else if (sent % 3 === 0 || sent === max) io.out(`From ${ME} icmp_seq=${sent} Destination Host Unreachable`);
    }
    if (sh.intr) io.out('^C');
    stamp(w, 'kali:ping:' + ip, 'read', 'kali', got ? 'ok' : 'fail');
    io.out(''); io.out(`--- ${target === ip ? ip : target} ping statistics ---`);
    io.out(`${sent} packets transmitted, ${got} received, ${got ? '' : '+' + sent + ' errors, '}${Math.round((sent - got) / sent * 100)}% packet loss, time ${Math.max(0, sent - 1) * 1001}ms`);
    if (got) { const mn = Math.min(...times), mx = Math.max(...times), av = times.reduce((a, b) => a + b, 0) / times.length; io.out(`rtt min/avg/max/mdev = ${mn.toFixed(3)}/${av.toFixed(3)}/${mx.toFixed(3)}/${((mx - mn) / 2).toFixed(3)} ms`); }
    sh.intr = false;
    return got ? 0 : 1;
  });
  // ---- Wi-Fi (CompTIA Linux+ lends you Kiwi's USB Wi-Fi adapter, wlan0). Only listens: it lists networks, nothing else. ----
  const hasWifi = () => !!(window.PERKS && window.PERKS('kaliwifi'));
  const noWifi = (io, cmd) => { io.err(`${cmd}: no wireless interface found`); io.out([['(Kiwi: earn CompTIA Linux+ at Byte Mart and I\'ll lend you my USB Wi-Fi adapter. Hoo!)', 'k-dim']]); return 1; };
  const bars = r => r >= -55 ? '\u2582\u2584\u2586\u2588' : r >= -67 ? '\u2582\u2584\u2586_' : r >= -75 ? '\u2582\u2584__' : '\u2582___';
  const quality = r => Math.max(0, Math.min(100, 2 * (r + 100)));
  const wifiList = (w, sh) => { const T = window.TOOLS; T.ensure(w); const l = T.wifiScan(w, 'kali', 'kali').filter(r => r.rssi != null); sh.changed(); return l.sort((a, b) => b.rssi - a.rssi); };
  const freqOf = r => r.band === '5' ? 5000 + 5 * r.ch : 2407 + 5 * r.ch;
  def('iwconfig', (sh, args, io) => {
    if (!hasWifi()) { io.out('lo        no wireless extensions.'); io.out(''); io.out('eth0      no wireless extensions.'); return 0; }
    ['lo        no wireless extensions.', '', 'eth0      no wireless extensions.', '', 'wlan0     IEEE 802.11  ESSID:off/any', '          Mode:Managed  Access Point: Not-Associated   Tx-Power=20 dBm', '          Retry short limit:7   RTS thr:off   Fragment thr:off', '          Power Management:off'].forEach(l => io.out(l));
    io.out([['(wlan0 isn\'t connected to anything: Kiwi\'s adapter is here just to listen for networks.)', 'k-dim']]);
    return 0;
  });
  def('nmcli', (sh, args, io) => {
    const w = sh.w(), a = args.join(' ');
    if (/^(d|dev|device)(\s+(s|status))?$/.test(a) || !a) {
      io.out('DEVICE  TYPE      STATE         CONNECTION'); io.out('eth0    ethernet  connected     Wired connection 1');
      io.out(hasWifi() ? 'wlan0   wifi      disconnected  --' : 'lo      loopback  connected     lo'); return 0;
    }
    if (/^(d|dev|device)\s+wifi(\s+(l|list))?(\s+--rescan\s+yes)?$/.test(a)) {
      if (!hasWifi()) { io.err('Error: No Wi-Fi device found.'); io.out([['(Kiwi: earn CompTIA Linux+ at Byte Mart and I\'ll lend you my USB Wi-Fi adapter. Hoo!)', 'k-dim']]); return 10; }
      io.out('IN-USE  BSSID              SSID               MODE   CHAN  RATE        SIGNAL  BARS  SECURITY');
      for (const r of wifiList(w, sh)) {
        const sec = r.sec === 'Open' ? '--' : r.sec.replace('-Personal', '').replace('-Enterprise', ' 802.1X');
        const line = `        ${r.mac.padEnd(17)}  ${(r.ssid || '--').padEnd(17)}  Infra  ${String(r.ch).padEnd(4)}  ${r.band === '5' ? '540 Mbit/s ' : '130 Mbit/s '}  ${String(quality(r.rssi)).padEnd(6)}  ${bars(r.rssi)}  ${sec}`;
        io.out(r.sec === 'Open' ? [[line, 'k-err']] : line);
      }
      return 0;
    }
    io.err(`Error: argument '${args[args.length - 1] || ''}' not understood. Try: nmcli dev wifi list`); return 2;
  });
  def('iw', (sh, args, io) => {
    const w = sh.w(), a = args.join(' ');
    if (!hasWifi()) return noWifi(io, 'iw');
    if (a === 'dev') { io.out('phy#0'); io.out('\tInterface wlan0'); io.out('\t\tifindex 3'); io.out('\t\ttype managed'); io.out('\t\ttxpower 20.00 dBm'); return 0; }
    if (/^dev wlan0 scan/.test(a)) {
      if (!sh.root) { io.err('command failed: Operation not permitted (-1)'); io.out([['(Scanning needs root. Try: sudo iw dev wlan0 scan)', 'k-dim']]); return 255; }
      for (const r of wifiList(w, sh)) {
        io.out(`BSS ${lc(r.mac)}(on wlan0)`); io.out(`\tfreq: ${freqOf(r)}`); io.out(`\tsignal: ${r.rssi.toFixed(2)} dBm`); io.out(`\tSSID: ${r.ssid}`);
        io.out(`\tDS Parameter set: channel ${r.ch}`);
        if (r.sec === 'Open') io.out([['\t(no RSN or WPA information: this network is OPEN, no password)', 'k-err']]);
        else { io.out('\tRSN:\t * Version: 1'); io.out(`\t\t * Authentication suites: ${/Enterprise/.test(r.sec) ? 'IEEE 802.1X' : /WPA3/.test(r.sec) ? 'SAE' : 'PSK'}`); }
      }
      return 0;
    }
    io.err('Usage: iw dev | sudo iw dev wlan0 scan'); return 1;
  });
  const OUT_OF_SCOPE = 'Only scan networks you own or have written permission to test. Scanning other people\'s systems without permission can be against the law. (Kiwi set this VM to refuse.)';
  def('nmap', async (sh, args, io) => {
    const w = sh.w();
    let sn = false, sv = false, ports = null, save = null, pn = false, needRoot = false;
    const targets = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-sn' || a === '-sP') sn = true;
      else if (a === '-sV' || a === '-A') sv = true;
      else if (a === '-sS' || a === '-O' || a === '-sU') needRoot = true;
      else if (a === '-Pn') pn = true;
      else if (a === '-p') ports = args[++i];
      else if (/^-p[\d-]/.test(a)) ports = a.slice(2);
      else if (a === '-p-') ports = '1-65535';
      else if (a === '-oN' || a === '-oA' || a === '-oG') save = args[++i];
      else if (/^-T\d$|^-v+$|^--open$|^-n$|^-F$|^--reason$/.test(a)) { /* fine, nothing changes in the training VM */ }
      else if (/^-/.test(a)) { io.err(`nmap: unrecognized option '${a}'. Try: nmap -sn 10.0.0.0/24  or  nmap -sV 10.0.0.10`); return 1; }
      else targets.push(a);
    }
    if (needRoot && !sh.root) { io.err('You requested a scan type which requires root privileges.'); io.err('QUITTING!'); return 1; }
    if (!targets.length) { io.out('Nmap 7.95 ( https://nmap.org )'); io.out('Usage: nmap [Scan Type(s)] [Options] {target specification}'); io.out('EXAMPLES:'); io.out('  nmap -sn 10.0.0.0/24      (which devices are up?)'); io.out('  nmap 10.0.0.10            (which ports are open on DC01?)'); io.out('  nmap -sV -p 21,3389 10.0.0.10'); return 0; }
    let list = [];
    for (const t of targets) {
      const r = expand(w, t);
      if (r.big) { io.err(`nmap: ${t} is a huge range. The office network is 10.0.0.0/24.`); return 1; }
      if (r.unknown) { io.err(`Failed to resolve "${t}".`); continue; }
      if (r.bad) { io.err(`nmap: couldn't read the target "${t}".`); return 1; }
      list.push(...r.ips.map(ip => ({ ip, name: r.name })));
    }
    if (!list.length) { io.err('WARNING: No targets were specified, so 0 hosts scanned.'); io.out('Nmap done: 0 IP addresses (0 hosts up) scanned in 0.04 seconds'); return 1; }
    const outside = list.filter(x => !inNet(x.ip) && x.ip !== '127.0.0.1');
    if (outside.length) {
      stamp(w, 'kali:scope', 'read', 'kali', outside[0].ip);
      io.err(`nmap: ${outside[0].name || outside[0].ip}${outside[0].name ? ' (' + outside[0].ip + ')' : ''} is outside scope.txt (10.0.0.0/24). Not scanning.`);
      io.out([[OUT_OF_SCOPE, 'k-dim']]); return 1;
    }
    let portList = null;
    if (ports) {
      portList = [];
      for (const part of String(ports).split(',')) { const m = part.trim().match(/^(\d+)(?:-(\d+))?$/); if (!m) { io.err(`Error #487: Your port specifications are illegal.  Example of proper form: "-100,200-1024,T:3000-4000,U:60000-"`); return 1; } const a = +m[1], z = m[2] ? +m[2] : a; portList.push([a, z]); }
    }
    const inPorts = p => !portList || portList.some(([a, z]) => p >= a && p <= z);
    const lines = [];
    const out = x => { io.out(x); lines.push(typeof x === 'string' ? x : x.map(s => s[0]).join('')); };
    const t0 = Date.now(), d = new Date();
    out(`Starting Nmap 7.95 ( https://nmap.org ) at ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())} ${(() => { try { return d.toLocaleTimeString('en-US', { timeZoneName: 'short' }).split(' ').pop(); } catch (e) { return ''; } })()}`);
    const table = hosts(w);
    let up = 0;
    if (sn) {
      if (!(await sleepMs(sh, Math.min(2400, 300 + list.length * 8)))) { out('^C'); sh.intr = false; return 130; }
      for (const x of list) {
        const h = table.find(y => y.ip === x.ip); if (!answers(h)) continue;
        up++; sh.seen.add(h.ip);
        out(`Nmap scan report for ${h.fqdn ? `${h.fqdn} (${h.ip})` : h.ip}`);
        out(`Host is up${h.self ? '' : ` (0.000${String(Math.floor(200 + (ipNum(h.ip) % 700))).padStart(3, '0')}s latency)`}.`);
        if (!h.self) out(`MAC Address: ${h.mac} (${h.vendor})`);
        if (!(await sleepMs(sh, 40))) break;
      }
      if (list.length >= 16) stamp(w, 'kali:sweep', 'read', 'kali', targets.join(' '));
      list.filter(x => answers(table.find(y => y.ip === x.ip))).forEach(x => stamp(w, 'kali:seen:' + x.ip, 'read'));
    } else {
      for (const x of list) {
        const h = table.find(y => y.ip === x.ip);
        if (!answers(h)) { if (list.length === 1) { if (!(await sleepMs(sh, 1500))) break; out('Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn'); } else if (pn) { out(`Nmap scan report for ${x.ip}`); out('Host is up.'); out('All 1000 scanned ports are in ignored states.'); } continue; }
        if (!(await sleepMs(sh, list.length > 1 ? 350 : 1400 + (sv ? 1600 : 0)))) break;
        up++; sh.seen.add(h.ip);
        out(`Nmap scan report for ${h.fqdn ? `${h.fqdn} (${h.ip})` : h.ip}`);
        out(`Host is up${h.self ? '' : ` (0.000${String(Math.floor(200 + (ipNum(h.ip) % 700))).padStart(3, '0')}s latency)`}.`);
        const open = h.ports.filter(p => inPorts(p[0]));
        stamp(w, 'kali:scan:' + h.ip, 'read', 'kali', open.map(p => p[0]).join(',') || 'none');
        const total = portList ? portList.reduce((s, [a, z]) => s + (z - a + 1), 0) : 1000;
        if (portList && total <= 25) {
          // a short list: nmap shows every port and its state
          out(sv ? 'PORT      STATE    SERVICE       VERSION' : 'PORT      STATE    SERVICE');
          for (const [a, z] of portList) for (let p = a; p <= z; p++) {
            const o = open.find(x => x[0] === p), nm = o ? o[1] : SVC[p] ? SVC[p][0] : PORTNAME[p] || { 22: 'ssh', 23: 'telnet', 25: 'smtp', 110: 'pop3', 143: 'imap' }[p] || 'unknown';
            out([[`${(p + '/tcp').padEnd(9)} `, ''], o ? ['open    ', 'k-ok'] : [h.os === 'win' ? 'filtered' : 'closed  ', 'k-dim'], [` ${sv && o ? nm.padEnd(13) + ' ' + (o[2] || '') : nm}`, '']]);
          }
        } else if (!open.length) {
          out(`All ${total} scanned ports on ${h.fqdn || h.ip} are in ignored states.`);
          out(`Not shown: ${total} ${h.os === 'win' ? 'filtered tcp ports (no-response)' : 'closed tcp ports (conn-refused)'}`);
        } else {
          if (total - open.length > 0) out(`Not shown: ${total - open.length} ${h.os === 'win' ? 'filtered tcp ports (no-response)' : 'closed tcp ports (reset)'}`);
          out(sv ? 'PORT      STATE SERVICE       VERSION' : 'PORT      STATE SERVICE');
          for (const [p, s, v] of open) out([[`${(p + '/tcp').padEnd(9)} `, ''], ['open ', 'k-ok'], [` ${sv ? s.padEnd(13) + ' ' + (v || '') : s}`, '']]);
        }
        if (!h.self) out(`MAC Address: ${h.mac} (${h.vendor})`);
        if (sv && h.os === 'win') out(`Service Info: Host: ${h.name || 'WINDOWS'}; OS: Windows; CPE: cpe:/o:microsoft:windows`);
        if (sv && h.kind === 'cam') out('Service Info: Device: webcam');
        if (list.length > 1) out('');
      }
    }
    if (sh.intr) { out('^C'); sh.intr = false; return 130; }
    const secs = Math.max(0.05, (Date.now() - t0) / 1000 + (sh.o.fast ? 1.2 : 0));
    if (!sn && list.length === 1) out('');
    if (sv && !sn) out('Service detection performed. Please report any incorrect results at https://nmap.org/submit/ .');
    out(`Nmap done: ${list.length} IP address${list.length === 1 ? '' : 'es'} (${up} host${up === 1 ? '' : 's'} up) scanned in ${secs.toFixed(2)} seconds`);
    if (save) {
      const p = resolve(sh.cwd, save);
      if (!writable(p) || !nodeAt(w, parentOf(p))) io.err(`Failed to open normal output file ${save} for writing`);
      else { putFile(w, p, { c: `# Nmap 7.95 scan as: nmap ${args.join(' ')}\n` + lines.join('\n') + '\n' }); sh.changed(); }
    }
    return 0;
  });
  function parseUrl(u) {
    const m = String(u).match(/^(?:(https?|ftp):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/i);
    if (!m) return null;
    const scheme = lc(m[1] || 'http');
    return { scheme, host: m[2], port: m[3] ? +m[3] : scheme === 'https' ? 443 : scheme === 'ftp' ? 21 : 80, path: m[4] || '/' };
  }
  async function fetchUrl(sh, io, url, cmd) {
    const w = sh.w(), u = parseUrl(url);
    if (!u) { io.err(`${cmd}: (3) URL rejected: Malformed input to a URL function`); return null; }
    const ip = dnsA(w, u.host);
    if (!ip) { io.err(`${cmd}: (6) Could not resolve host: ${u.host}`); return null; }
    if (!inNet(ip)) { io.err(`${cmd}: (7) Failed to connect to ${u.host} port ${u.port} after 2 ms: Couldn't connect to server`); io.out([['(This training VM is only connected to the office network, so it can\'t reach the internet.)', 'k-dim']]); return null; }
    if (!(await sleepMs(sh, 250))) return null;
    const page = webPage(w, ip, u.port, u.path);
    stamp(w, 'kali:web:' + ip, 'read', 'kali', String(u.port));
    if (!page) { io.err(`${cmd}: (7) Failed to connect to ${u.host} port ${u.port} after 1 ms: Couldn't connect to server`); return null; }
    if (page.ftp) { io.err(`${cmd}: that's an FTP server. FTP sends usernames, passwords and files as plain text that anyone on the network could read. No thanks!`); return null; }
    return page;
  }
  def('curl', async (sh, args, io) => {
    const { flags, rest } = splitFlags(args, 'oXHdAu');
    if (!rest.length) { io.err('curl: try \'curl --help\' or \'curl --manual\' for more information'); return 2; }
    const page = await fetchUrl(sh, io, rest[0], 'curl'); if (!page) return 7;
    if (page.empty) { io.err('curl: (52) Empty reply from server'); return 52; }
    const head = [`HTTP/1.1 ${page.status || '200 OK'}`, `Content-Type: ${page.type}`, `Server: ${page.server}`, `Date: ${new Date().toUTCString()}`, `Content-Length: ${utf8(page.body.join('\n')).length}`];
    if (flags.I || flags.head) { head.forEach(l => io.out(l)); return 0; }
    if (flags.o) { const w = sh.w(), p = resolve(sh.cwd, flags.o); if (!writable(p)) { io.err(`curl: (23) Failure writing output to destination`); return 23; } putFile(w, p, { c: page.body.join('\n') + '\n' }); sh.changed(); if (!flags.s) io.out('  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current'); return 0; }
    if (flags.i) { head.forEach(l => io.out(l)); io.out(''); }
    page.body.forEach(l => io.out(l));
    return 0;
  });
  def('wget', async (sh, args, io) => {
    const rest = args.filter(a => !a.startsWith('-'));
    if (!rest.length) { io.err('wget: missing URL'); return 1; }
    const page = await fetchUrl(sh, io, rest[0], 'wget'); if (!page) return 4;
    if (page.empty) { io.err('wget: no data received'); return 4; }
    const w = sh.w(), p = resolve(sh.cwd, 'index.html');
    if (!writable(p)) { io.err('index.html: Permission denied'); return 3; }
    io.out(`--${new Date().toISOString().slice(0, 19).replace('T', ' ')}--  ${rest[0]}`);
    io.out('HTTP request sent, awaiting response... 200 OK'); io.out(`Saving to: 'index.html'`);
    putFile(w, p, { c: page.body.join('\n') + '\n' }); sh.changed();
    io.out(''); io.out(`'index.html' saved`); return 0;
  });
  def('dig nslookup host', (sh, args, io, cmd) => {
    const w = sh.w();
    const short = args.includes('+short'), rev = args.includes('-x');
    let q = args.filter(a => !a.startsWith('+') && a !== '-x' && !/^@/.test(a) && !/^(A|AAAA|MX|TXT|NS|ANY|PTR)$/i.test(a))[0];
    if (!q) { if (cmd === 'dig') { io.out('; <<>> DiG 9.20.11-4-Debian <<>>'); io.out(';; global options: +cmd'); io.out(';; Got answer: the root servers (.)'); return 0; } io.err(`Usage: ${cmd} NAME`); return 1; }
    const isIp = ipNum(q) != null;
    const ptr = isIp || rev;
    const ans = ptr ? dnsPTR(w, q) : dnsA(w, q);
    stamp(w, 'kali:dns:' + lc(q), 'read', 'kali', ans || 'none');
    const rname = ptr ? q.split('.').reverse().join('.') + '.in-addr.arpa' : lc(q).replace(/\.$/, '');
    if (cmd === 'host') { if (!ans) { io.err(`Host ${ptr ? rname : q} not found: 3(NXDOMAIN)`); return 1; } io.out(ptr ? `${rname} domain name pointer ${ans}.` : `${lc(q)} has address ${ans}`); return 0; }
    if (cmd === 'nslookup') {
      io.out(`Server:\t\t${DNS}`); io.out(`Address:\t${DNS}#53`); io.out('');
      if (!ans) { io.err(`** server can't find ${ptr ? rname : q}: NXDOMAIN`); return 1; }
      if (ptr) io.out(`${rname}\tname = ${ans}.`); else { if (!/\.mochi\.local$/.test(lc(q)) && lc(q) !== 'mochi.local' && !inNet(ans)) io.out('Non-authoritative answer:'); io.out(`Name:\t${/\./.test(q) ? lc(q) : lc(q) + '.mochi.local'}`); io.out(`Address: ${ans}`); }
      io.out(''); return 0;
    }
    if (short) { if (ans) io.out(ptr ? ans + '.' : ans); return 0; }
    io.out(''); io.out(`; <<>> DiG 9.20.11-4-Debian <<>> ${args.join(' ')}`); io.out(';; global options: +cmd'); io.out(';; Got answer:');
    io.out(`;; ->>HEADER<<- opcode: QUERY, status: ${ans ? 'NOERROR' : 'NXDOMAIN'}, id: ${10000 + (sha256(q).charCodeAt(3) * 97) % 50000}`);
    io.out(`;; flags: qr rd ra; QUERY: 1, ANSWER: ${ans ? 1 : 0}, AUTHORITY: 0, ADDITIONAL: 1`); io.out('');
    io.out(';; QUESTION SECTION:'); io.out(`;${rname}.\t\tIN\t${ptr ? 'PTR' : 'A'}`); io.out('');
    if (ans) { io.out(';; ANSWER SECTION:'); io.out([[`${rname}.\t300\tIN\t${ptr ? 'PTR' : 'A'}\t`, ''], [ptr ? ans + '.' : ans, 'k-hit']]); io.out(''); }
    io.out(`;; Query time: ${3 + (q.length % 20)} msec`); io.out(`;; SERVER: ${DNS}#53(${DNS}) (UDP)`); io.out(`;; WHEN: ${new Date().toUTCString()}`); io.out(';; MSG SIZE  rcvd: 72'); io.out('');
    return 0;
  });
  def('whois', (sh, args, io) => {
    const w = sh.w(); const q = lc(args.find(a => !a.startsWith('-')) || '');
    if (!q) { io.err('Usage: whois DOMAIN'); return 1; }
    stamp(w, 'kali:whois:' + q, 'read');
    const dom = Object.keys(WHOIS).find(k => q === k || q.endsWith('.' + k));
    if (ipNum(q) != null) { io.out(inNet(q) ? `% ${q} is a private address (10.0.0.0/8). It's on our own network, so there's no public owner.` : '% This address is in a documentation range (RFC 5737): made-up addresses used in examples and training.'); return 0; }
    if (!dom) { io.out(`No match for "${q.toUpperCase()}".`); return 1; }
    if (dom === 'mochi.local') { io.out('% .local names are only used inside a private network. They are not registered on the internet.'); return 0; }
    const [org, reg, days] = WHOIS[dom], made = new Date(Date.now() - days * DAY);
    [`Domain Name: ${dom.toUpperCase()}`, `Registrar: ${reg}`, `Creation Date: ${made.toISOString().slice(0, 10)}T08:14:22Z  (${days < 60 ? days + ' days ago!' : Math.round(days / 365) + ' years ago'})`, `Registry Expiry Date: ${new Date(made.getTime() + 365 * DAY * (days < 60 ? 1 : 10)).toISOString().slice(0, 10)}T08:14:22Z`,
      `Registrant Organization: ${org}`, 'Name Server: NS1.' + reg.split(' ')[0].toUpperCase().replace(/[^A-Z]/g, '') + '.EXAMPLE'].forEach(l => io.out(l));
    return 0;
  });
  def('tcpdump', async (sh, args, io) => {
    const w = sh.w(); const { flags, rest } = splitFlags(args, 'rcwi');
    if (!flags.r) {
      if (!sh.root) { io.err('tcpdump: eth0: You don\'t have permission to perform this capture on that device'); io.err('(socket: Operation not permitted)'); io.out([['(Capturing live traffic needs root: sudo tcpdump -i eth0. Or read a saved capture: tcpdump -r FILE)', 'k-dim']]); return 1; }
      io.err('tcpdump: verbose output suppressed, use -v[v]... for full protocol decode'); io.err('listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes');
      let n = 0; const mk = () => { const t = Date.now(); const k = n % 4; return k === 0 ? `${tsOf(t)} ARP, Request who-has 10.0.0.1 tell 10.0.0.${21 + (n % 6)}, length 46` : k === 1 ? `${tsOf(t)} IP ${ME}.${40000 + n} > 10.0.0.10.53: ${3000 + n}+ A? dc01.mochi.local. (34)` : k === 2 ? `${tsOf(t)} IP 10.0.0.10.53 > ${ME}.${40000 + n - 1}: ${3000 + n - 1} 1/0/0 A 10.0.0.10 (50)` : `${tsOf(t)} IP6 fe80::215:5dff:fe0a:10.5353 > ff02::fb.5353: 0 PTR (QM)? _printer._tcp.local. (40)`; };
      const lim = flags.c ? parseInt(flags.c, 10) : 30;
      while (n < lim && (await sleepMs(sh, 450))) { io.out(mk()); n++; }
      if (sh.intr) io.out('^C');
      io.err(`${n} packets captured`); io.err(`${n} packets received by filter`); io.err('0 packets dropped by kernel');
      sh.intr = false; return 0;
    }
    const p = resolve(sh.cwd, flags.r), n = nodeAt(w, p);
    if (!n) { io.err(`tcpdump: ${flags.r}: No such file or directory`); return 1; }
    if (!n.pcap) { io.err(`tcpdump: ${flags.r}: unknown file format`); return 1; }
    let filter;
    try { filter = pcapFilter(w, rest); } catch (e) { io.err('tcpdump: ' + e.message); return 1; }
    (io.note || io.err)(`reading from file ${flags.r}, link-type EN10MB (Ethernet), snapshot length 262144`);
    stamp(w, 'kali:pcap:' + p, 'read', 'kali', rest.join(' '));
    let pk = PCAP[n.pcap](w).filter(filter);
    if (flags.c) pk = pk.slice(0, parseInt(flags.c, 10) || 0);
    for (const x of pk) io.out(pcapLine(w, x, !!flags.n));
    return 0;
  });

  // ---------- the parser: quotes, $VARS, ~, globs, pipes |, ; and &&, > and >> ----------
  function tokenize(line) {
    const toks = []; let cur = null, i = 0, q = null;
    const push = () => { if (cur !== null) toks.push(cur); cur = null; };
    while (i < line.length) {
      const c = line[i];
      if (q) { if (c === q) { q = null; i++; continue; } if (q === '"' && c === '\\' && /["\\$`]/.test(line[i + 1] || '')) { cur.v += line[i + 1]; i += 2; continue; } cur.v += c; cur.quoted = true; i++; continue; }
      if (c === '\'' || c === '"') { if (!cur) cur = { v: '', quoted: true }; cur.quoted = true; q = c; i++; continue; }
      if (c === '\\') { if (!cur) cur = { v: '' }; cur.v += line[i + 1] || ''; cur.quoted = true; i += 2; continue; }
      if (/\s/.test(c)) { push(); i++; continue; }
      if (c === '#' && !cur) break;
      const op = line.slice(i).match(/^(2>>|2>|&&|\|\||>>|>|\||;|&)/);
      if (op) { push(); toks.push({ op: op[1] }); i += op[1].length; continue; }
      if (!cur) cur = { v: '' };
      cur.v += c; i++;
    }
    if (q) return { error: 'zsh: unmatched ' + q };
    push();
    return { toks };
  }
  function expandWord(sh, t) {
    if (t.op) return [t];
    let v = t.v;
    if (!t.quoted || !/^['"]/.test(v)) {
      v = v.replace(/\$(HOME|USER|PWD|SHELL|HOSTNAME|\?)/g, (m, k) => ({ HOME, USER: 'kali', PWD: sh.cwd, SHELL: '/usr/bin/zsh', HOSTNAME: 'kali', '?': String(sh.last) }[k]));
    }
    if (!t.quoted && (v === '~' || v.startsWith('~/'))) v = HOME + v.slice(1);
    if (!t.quoted && /[*?]/.test(v)) {
      const w = sh.w();
      const dirPart = v.includes('/') ? v.slice(0, v.lastIndexOf('/') + 1) : '', pat = v.slice(dirPart.length);
      if (!/[*?]/.test(dirPart)) {
        const re = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
        const dir = resolve(sh.cwd, dirPart || '.');
        const hits = isDir(nodeAt(w, dir)) ? kids(w, dir).map(baseOf).filter(n => re.test(n) && (pat.startsWith('.') || !n.startsWith('.'))) : [];
        if (hits.length) return hits.map(n => ({ v: dirPart + n }));
        return [{ v, nomatch: true }];
      }
    }
    return [{ v, quoted: t.quoted }];
  }

  class Shell {
    // o: { world: () => w, print(x, cls), clear(), exit(), edit(path, text, canWrite) -> Promise<text|null>, changed(), fast }
    constructor(o) { this.o = o; this.cwd = HOME; this.prev = HOME; this.hist = []; this.intr = false; this.busy = false; this.last = 0; this.root = false; this.seen = new Set(); }
    w() { const w = this.o.world(); ensure(w); tick(w); return w; }
    changed() { if (this.o.changed) this.o.changed(); }
    prompt() { return { user: 'kali', host: 'kali', path: tilde(this.cwd) }; }
    interrupt() { if (this.busy) this.intr = true; }
    async run(line) {
      line = String(line || '');
      if (line.trim()) { if (this.hist[this.hist.length - 1] !== line) this.hist.push(line); if (this.hist.length > 300) this.hist.shift(); }
      const tk = tokenize(line);
      if (tk.error) { this.o.print(tk.error, 'k-err'); this.last = 1; return 1; }
      // split into ; / && / || chains, then pipelines
      const chains = []; let cur = [], how = ';';
      for (const t of tk.toks) { if (t.op === ';' || t.op === '&&' || t.op === '||' || t.op === '&') { chains.push({ toks: cur, how }); cur = []; how = t.op === '&' ? ';' : t.op; } else cur.push(t); }
      chains.push({ toks: cur, how });
      this.busy = true; this.intr = false;
      try {
        for (const c of chains) {
          if (!c.toks.length) continue;
          if (c.how === '&&' && this.last !== 0) continue;
          if (c.how === '||' && this.last === 0) continue;
          this.last = await this.pipeline(c.toks);
          if (this.intr) break;
        }
      } catch (e) { this.o.print('zsh: ' + (e && e.message || e), 'k-err'); this.last = 1; }
      this.busy = false; this.intr = false;
      return this.last;
    }
    async pipeline(toks) {
      const stages = [[]];
      for (const t of toks) { if (t.op === '|' ) stages.push([]); else stages[stages.length - 1].push(t); }
      let input = null, code = 0;
      for (let s = 0; s < stages.length; s++) {
        let words = [], redir = null, errNull = false;
        const raw = stages[s];
        for (let i = 0; i < raw.length; i++) {
          const t = raw[i];
          if (t.op === '>' || t.op === '>>') { const f = raw[++i]; if (!f || f.op) { this.o.print('zsh: parse error near `\\n\'', 'k-err'); return 1; } redir = { path: expandWord(this, f)[0].v, append: t.op === '>>' }; continue; }
          if (t.op === '2>' || t.op === '2>>') { const f = raw[++i]; if (f && !f.op && f.v === '/dev/null') errNull = true; continue; }
          words.push(...expandWord(this, t));
        }
        if (!words.length) { this.o.print('zsh: parse error near `|\'', 'k-err'); return 1; }
        const nomatch = words.find(x => x.nomatch);
        if (nomatch) { this.o.print(`zsh: no matches found: ${nomatch.v}`, 'k-err'); return 1; }
        const last = s === stages.length - 1, piped = !last || !!redir;
        // The shell opens the > file BEFORE the command runs (so > empties it first), and as you, not as root.
        let target = null;
        if (redir && last) {
          const w = this.w(), p = resolve(this.cwd, redir.path), rn = nodeAt(w, p);
          if (p !== '/dev/null') {
            const why = isDir(rn) ? 'is a directory' : !nodeAt(w, parentOf(p)) ? 'no such file or directory' : !canW(this, w, p) ? 'permission denied' : '';
            if (why) { this.o.print(`zsh: ${why}: ${redir.path}`, 'k-err'); return 1; }
            if (!redir.append || !rn) { const base = Object.assign({}, rn || {}); for (const k of ['gen', 'sys', 'bin', 'pcap']) delete base[k]; w.kali.fs[p] = Object.assign(base, { c: '', t: Date.now() }); }
            target = { w, p, existed: !!rn };
          }
        }
        const buf = [];
        const io = {
          stdin: input, piped,
          out: x => { if (piped) buf.push(typeof x === 'string' ? x : x.map(p => p[0]).join('')); else this.o.print(x, ''); },
          err: x => { if (!errNull) this.o.print(x, 'k-err'); },
          // stderr chatter that isn't an error (tcpdump's header): skips the pipe like stderr, but in grey.
          note: x => { if (!errNull) this.o.print(x, 'k-dim'); },
        };
        code = await this.exec(words.map(x => x.v), io, this.root);
        input = buf;
        if (target) {
          const { w, p, existed } = target, cur = nodeAt(w, p) || {};
          const text = buf.length ? buf.join('\n') + '\n' : '';
          const old = redir.append ? (textOf(w, cur) || '') : '';
          const base = Object.assign({}, cur); for (const k of ['gen', 'sys', 'bin', 'pcap']) delete base[k];
          if (text && noSpace(this, w)) {
            this.o.print(`${words[0].v}: write error: No space left on device`, 'k-err'); code = 1;
            if (!redir.append || !existed) putFile(w, p, Object.assign(base, { c: old }), 'kali', existed ? 'write' : 'create');
          } else putFile(w, p, Object.assign(base, { c: old + (old && !old.endsWith('\n') ? '\n' : '') + text }), 'kali', existed ? 'write' : 'create');
          this.changed();
        }
        if (this.intr) break;
      }
      return code;
    }
    async exec(argv, io, root) {
      let [cmd, ...args] = argv;
      // /usr/sbin/sshd, /bin/ls ... run the same command as its short name.
      const pm = String(cmd).match(/^\/(?:usr\/)?s?bin\/([^/]+)$/); if (pm && CMDS[pm[1]]) cmd = pm[1];
      const fn = CMDS[cmd];
      if (!fn) {
        if (/^[A-Z][a-z]+-[A-Z]/.test(cmd)) { io.err(`zsh: command not found: ${cmd}`); io.err('(That\'s a PowerShell command! This is Linux. PowerShell is the blue window on DC01.)'); return 127; }
        if (/^(ipconfig|dir|cls|type)$/i.test(cmd)) { const alt = { ipconfig: 'ip a', dir: 'ls', cls: 'clear', type: 'cat' }[lc(cmd)]; io.err(`zsh: command not found: ${cmd}`); io.err(`(That's the Windows name. On Linux it's: ${alt})`); return 127; }
        io.err(`zsh: command not found: ${cmd}`);
        if (sh_hint(cmd)) io.err(sh_hint(cmd)); else io.err('(Type help to see the commands on this VM.)');
        return 127;
      }
      if (ADMIN.includes(cmd) && !hasAdmin()) { io.err(`zsh: command not found: ${cmd}`); io.out([['(Kiwi: the Linux admin tools (df, du, crontab, systemctl, journalctl...) come with CompTIA Linux+. Earn it at Byte Mart, the vending machine in the break room, and I\'ll show you how to look after this VM. Hoo!)', 'k-dim']]); return 127; }
      if (args[0] === '--help' && HELP[cmd]) { io.out(`Usage: ${HELP[cmd][0]}`); io.out(HELP[cmd][1]); return 0; }
      const was = this.root; this.root = !!root;
      try { const r = await fn(this, args, io, cmd); return typeof r === 'number' ? r : 0; } finally { this.root = was; }
    }
    // Tab: finish a command or file name. Returns { line, list } (list = the choices when there's more than one).
    complete(line) {
      const m = String(line).match(/^(.*?)(\S*)$/), before = m[1], word = m[2];
      const first = !before.trim() || /(\||;|&&|sudo)\s*$/.test(before);
      let cands;
      if (first && !word.includes('/')) cands = Object.keys(CMDS).filter(c => c.startsWith(word)).sort().map(c => ({ full: c, show: c, dir: false }));
      else {
        const w = this.w();
        const exp = word.startsWith('~') ? HOME + word.slice(1) : word;
        const dirPart = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : '', base = exp.slice(dirPart.length);
        const dir = resolve(this.cwd, dirPart || '.');
        const shownDir = word.includes('/') ? word.slice(0, word.lastIndexOf('/') + 1) : '';
        cands = isDir(nodeAt(w, dir)) && !nodeAt(w, dir).lock ? kids(w, dir).map(baseOf).filter(n => n.startsWith(base) && (base.startsWith('.') || !n.startsWith('.'))).map(n => ({ full: shownDir + n, show: n, dir: isDir(nodeAt(w, dir === '/' ? '/' + n : dir + '/' + n)) })) : [];
      }
      if (!cands.length) return { line, list: [] };
      if (cands.length === 1) { const c = cands[0]; return { line: before + c.full.replace(/ /g, '\\ ') + (c.dir ? '/' : ' '), list: [] }; }
      let pre = cands[0].full;
      for (const c of cands) while (!c.full.startsWith(pre)) pre = pre.slice(0, -1);
      return { line: before + pre, list: cands.map(c => c.show + (c.dir ? '/' : '')) };
    }
  }
  // A friendly nudge for tools this training VM leaves out on purpose.
  function sh_hint(cmd) {
    if (cmd === 'ssh' || cmd === 'scp') return `(There's no SSH client on Kiwi's training VM. You look after the SSH server here: try systemctl status ssh.)`;
    if (/^(python3?|perl|ruby|gcc|make|ftp|telnet|nc|ncat|netcat|wireshark|firefox|code)$/.test(cmd)) return `(${cmd} isn't set up on Kiwi's training VM. Type help to see what is.)`;
    return '';
  }

  window.KALI = { HOME, ME, NET, seed, ensure, SC, Shell, hosts, dnsA, dnsPTR, sha256, b64enc, b64dec, tilde, resolve, nodeAt, linesOf, textOf, kids, baseOf, FLAGS, REAL_MM, FAKE_MM, CRUMBLE, HELP, GROUPS,
    diskInfo, hum, captureJob, svcOn, svcOf, sshdParse, keyLines, fingerprint, journal, modeOf: (w, p) => modeOf(p, nodeAt(w, p)), ownerOf: (w, p) => ownerOf(p, nodeAt(w, p)),
    CAPDIR, cronPath, AKEYS, PRIV, KIWI_KEY, ZIGGY_KEY, SSHD_DEFAULT };
})();
