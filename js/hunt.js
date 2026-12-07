// hunt.js: Advanced hunting for Mochi Security Center (unlocked by Microsoft SC-200). No DOM here: the screen is js/apps/hunt.js.
// Four tables are built from the world: EmailEvents and UrlClickEvents come from the portal's mail (w.portal.msgs),
// DeviceProcessEvents and DeviceFileEvents from w.hunt (background activity on every device, plus side job scenarios).
// A small KQL engine answers queries. Actions go through window.SEC where the rest of the game already looks:
// soft delete uses SEC.softDelete, isolation uses SEC.isolate. "Stop and quarantine file" lives in w.hunt.
// Every query stamps a read: id 'hunt:query', d = the table, so graders can ask "did they hunt EmailEvents?".
(function () {
  'use strict';
  const SEC = window.SEC, AD = window.AD;
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const lc = s => String(s == null ? '' : s).toLowerCase();

  // A stable fake hash: the same text always gives the same hex, so the same file has the same SHA256 everywhere.
  function hexOf(str, n) {
    let out = '', h = 0x811c9dc5, s = String(str);
    while (out.length < n) {
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      h ^= out.length * 2654435761; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
      out += h.toString(16).padStart(8, '0');
    }
    return out.slice(0, n);
  }
  const sha = name => hexOf('sha256:' + lc(name), 64);
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s % 100000) / 100000; }; }

  // ---------------- schema ----------------
  // [column, type, what it means]
  const SCHEMA = {
    EmailEvents: [
      ['Timestamp', 'datetime', 'When the email arrived'],
      ['NetworkMessageId', 'string', 'The ID of one email. Every copy from one send shares it'],
      ['InternetMessageId', 'string', 'The Message-ID header the sender set'],
      ['SenderFromAddress', 'string', 'The From address people see'],
      ['SenderFromDomain', 'string', 'The domain of the From address'],
      ['SenderDisplayName', 'string', 'The sender name people see'],
      ['SenderIPv4', 'string', 'The IP address of the server that sent it'],
      ['RecipientEmailAddress', 'string', 'The mailbox it was delivered to'],
      ['Subject', 'string', 'The subject line'],
      ['EmailDirection', 'string', 'Inbound, Outbound or Intra-org'],
      ['DeliveryAction', 'string', 'What happened when it arrived: Delivered, Junked or Blocked'],
      ['DeliveryLocation', 'string', 'Where it was first delivered'],
      ['LatestDeliveryLocation', 'string', 'Where it is now (after anyone moved or deleted it)'],
      ['ThreatTypes', 'string', 'What Defender thought it was, if anything'],
      ['AuthenticationDetails', 'string', 'SPF, DKIM and DMARC results'],
      ['UrlCount', 'long', 'How many links are in it'],
      ['AttachmentCount', 'long', 'How many attachments it has'],
    ],
    UrlClickEvents: [
      ['Timestamp', 'datetime', 'When the link was clicked'],
      ['Url', 'string', 'The link that was clicked'],
      ['ActionType', 'string', 'ClickAllowed or ClickBlocked (Safe Links decides)'],
      ['AccountUpn', 'string', 'Who clicked'],
      ['Workload', 'string', 'Where the link was: Email, Teams or Office'],
      ['NetworkMessageId', 'string', 'The email the link was in'],
      ['IPAddress', 'string', 'The IP address of the device that clicked'],
      ['IsClickedThrough', 'long', '1 if they went on to the page'],
    ],
    DeviceProcessEvents: [
      ['Timestamp', 'datetime', 'When the program started'],
      ['DeviceName', 'string', 'The computer it ran on'],
      ['ActionType', 'string', 'ProcessCreated'],
      ['AccountName', 'string', 'The account that ran it'],
      ['FileName', 'string', 'The program\'s file name'],
      ['FolderPath', 'string', 'The full path of the program'],
      ['ProcessCommandLine', 'string', 'The command line it started with'],
      ['ProcessId', 'long', 'Its process ID'],
      ['InitiatingProcessFileName', 'string', 'The program that started it (its parent)'],
      ['SHA256', 'string', 'The file\'s fingerprint. Same file, same hash'],
    ],
    DeviceFileEvents: [
      ['Timestamp', 'datetime', 'When it happened'],
      ['DeviceName', 'string', 'The computer'],
      ['ActionType', 'string', 'FileCreated, FileModified, FileRenamed or FileDeleted'],
      ['FileName', 'string', 'The file\'s name'],
      ['FolderPath', 'string', 'The full path of the file'],
      ['FileSize', 'long', 'Size in bytes'],
      ['SHA256', 'string', 'The file\'s fingerprint'],
      ['InitiatingProcessFileName', 'string', 'The program that touched the file'],
      ['InitiatingProcessAccountName', 'string', 'The account that program ran as'],
    ],
  };
  const TABLES = Object.keys(SCHEMA);
  const colsOf = t => SCHEMA[t].map(c => c[0]);
  const typeOf = (t, c) => { const x = SCHEMA[t] && SCHEMA[t].find(k => k[0] === c); return x ? x[1] : ''; };

  // ---------------- background activity ----------------
  const P = {
    explorer: ['explorer.exe', 'C:\\Windows\\explorer.exe', 'C:\\Windows\\Explorer.EXE', 'userinit.exe', true],
    userinit: ['userinit.exe', 'C:\\Windows\\System32\\userinit.exe', 'C:\\Windows\\system32\\userinit.exe', 'winlogon.exe', true],
    edge: ['msedge.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" --profile-directory=Default', 'explorer.exe', true],
    outlook: ['OUTLOOK.EXE', 'C:\\Program Files\\Microsoft Office\\root\\Office16\\OUTLOOK.EXE', '"C:\\Program Files\\Microsoft Office\\root\\Office16\\OUTLOOK.EXE"', 'explorer.exe', true],
    teams: ['ms-teams.exe', 'C:\\Program Files\\WindowsApps\\MSTeams_24295.605.3225.8804_x64__8wekyb3d8bbwe\\ms-teams.exe', '"ms-teams.exe" msteams:system-initiated', 'explorer.exe', true],
    onedrive: ['OneDrive.exe', 'C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe', '"C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe" /background', 'explorer.exe', true],
    defender: ['MsMpEng.exe', 'C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\4.18.24090.11-0\\MsMpEng.exe', '"MsMpEng.exe"', 'services.exe', true],
    svchost: ['svchost.exe', 'C:\\Windows\\System32\\svchost.exe', 'C:\\Windows\\system32\\svchost.exe -k netsvcs -p -s Schedule', 'services.exe', true],
    ps: ['powershell.exe', 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', '"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"', 'explorer.exe', true],
    mmc: ['mmc.exe', 'C:\\Windows\\System32\\mmc.exe', '"C:\\Windows\\system32\\mmc.exe" "C:\\Windows\\system32\\dsa.msc"', 'explorer.exe', true],
    dns: ['dns.exe', 'C:\\Windows\\System32\\dns.exe', 'C:\\Windows\\system32\\dns.exe', 'services.exe', true],
    kitchen: ['KitchenDisplay.exe', 'C:\\Program Files\\Mochi\\KitchenDisplay\\KitchenDisplay.exe', '"C:\\Program Files\\Mochi\\KitchenDisplay\\KitchenDisplay.exe" --fullscreen', 'explorer.exe', false],
    pos: ['MochiPOS.exe', 'C:\\Program Files\\Mochi POS\\MochiPOS.exe', '"C:\\Program Files\\Mochi POS\\MochiPOS.exe" /register', 'explorer.exe', false],
    canva: ['Canva.exe', 'C:\\Users\\snibbles\\AppData\\Local\\Programs\\Canva\\Canva.exe', '"C:\\Users\\snibbles\\AppData\\Local\\Programs\\Canva\\Canva.exe"', 'explorer.exe', false],
    cmd: ['cmd.exe', 'C:\\Windows\\System32\\cmd.exe', 'C:\\Windows\\system32\\cmd.exe', 'explorer.exe', true],
    schtasks: ['schtasks.exe', 'C:\\Windows\\System32\\schtasks.exe', 'schtasks.exe', 'cmd.exe', true],
  };
  const DOCS = ['Invoice_%d.pdf', 'Order_%d.xlsx', 'Menu draft %d.docx', 'Timesheet week %d.xlsx', 'Delivery route %d.pdf', 'Photo_%d.jpg'];
  let pidN = 4000;
  function procRow(dev, t, user, key, o) {
    const p = P[key] || key; o = o || {};
    const name = o.name || p[0], path = o.path || p[1];
    return { Timestamp: Math.round(t), DeviceName: dev, ActionType: 'ProcessCreated', AccountName: user, FileName: name, FolderPath: path, ProcessCommandLine: o.cmd || p[2],
      ProcessId: (pidN += 4 + (pidN % 97)), InitiatingProcessFileName: o.parent || p[3], SHA256: o.sha || sha(name), _ms: o.ms != null ? o.ms : !!p[4] };
  }
  function fileRow(dev, t, act, name, path, o) {
    o = o || {};
    return { Timestamp: Math.round(t), DeviceName: dev, ActionType: act, FileName: name, FolderPath: path, FileSize: o.size || 0, SHA256: o.sha || sha(name),
      InitiatingProcessFileName: o.parent || 'explorer.exe', InitiatingProcessAccountName: o.user || 'system', _ms: !!o.ms };
  }
  function usersOn(w, dev) {
    const d = SEC.device(w, dev); const out = Object.keys(SEC.HOME_PC).filter(s => SEC.HOME_PC[s] === dev && AD.user(w, s));
    if (d && d.user && !out.includes(d.user) && d.user !== 'administrator') out.unshift(d.user);
    return out;
  }
  function seed(w) {
    const now = Date.now(), r = rng(20261207);
    const H = w.hunt = { proc: [], file: [], threats: [], quar: [], actions: [], recent: [], nextAct: 1 };
    const devs = (w.portal && w.portal.devices) || [];
    const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
    for (const d of devs) {
      const users = usersOn(w, d.name);
      for (let day = 6; day >= 0; day--) {
        const start = day0.getTime() - day * DAY + 7 * HOUR + r() * 2 * HOUR;
        if (start > now - 20 * MIN) continue;
        const at = k => Math.min(now - 2 * MIN, start + k * MIN + r() * 4 * MIN);
        H.proc.push(procRow(d.name, start - 12 * MIN, 'system', 'defender'));
        if (d.name === 'DC01') {
          H.proc.push(procRow(d.name, start - 11 * MIN, 'system', 'dns'));
          if (r() < 0.6) H.proc.push(procRow(d.name, at(40), 'administrator', 'ps'));
          if (r() < 0.5) H.proc.push(procRow(d.name, at(70), 'administrator', 'mmc'));
          continue;
        }
        if (!users.length) continue;
        const u = users[Math.floor(r() * users.length)];
        H.proc.push(procRow(d.name, at(0), u, 'userinit'), procRow(d.name, at(1), u, 'explorer'), procRow(d.name, at(2), u, 'onedrive'), procRow(d.name, at(3), u, 'edge'));
        if (/OFFICE|LAPTOP|IT-PC/.test(d.name)) H.proc.push(procRow(d.name, at(5), u, 'outlook'), procRow(d.name, at(6), u, 'teams'));
        if (d.name === 'BAKERY-PC-01') H.proc.push(procRow(d.name, at(2), u, 'kitchen'));
        if (/FRONT-PC/.test(d.name)) H.proc.push(procRow(d.name, at(2), u, 'pos'));
        if (d.name === 'OFFICE-PC-02') H.proc.push(procRow(d.name, at(30), u, 'canva'));
        if (d.name === 'IT-PC-01') H.proc.push(procRow(d.name, at(20), u, 'ps'), procRow(d.name, at(25), u, 'mmc'));
        if (/OFFICE|LAPTOP|IT-PC/.test(d.name)) {
          const n = 1 + Math.floor(r() * 2);
          for (let i = 0; i < n; i++) {
            const nm = DOCS[Math.floor(r() * DOCS.length)].replace('%d', String(100 + Math.floor(r() * 900)));
            H.file.push(fileRow(d.name, at(60 + i * 90), 'FileCreated', nm, `C:\\Users\\${u}\\Downloads\\${nm}`, { user: u, parent: /OFFICE|LAPTOP/.test(d.name) && r() < 0.5 ? 'OUTLOOK.EXE' : 'msedge.exe', size: 20000 + Math.floor(r() * 900000) }));
          }
        }
      }
    }
    return H;
  }
  function ensure(w) { if (w && w.portal && !w.hunt) seed(w); return w; }
  if (window.TOOLS && window.TOOLS.onEnsure) window.TOOLS.onEnsure(ensure);

  // ---------------- tables ----------------
  const netId = m => { const h = hexOf('nmid:' + (m.camp || m.id) + ':' + m.from + ':' + m.subject, 32); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`; };
  const upnOf = sam => lc(sam) + '@mochi.local';
  const locOf = f => f === 'Junk Email' ? 'Junk folder' : f === 'Deleted Items' ? 'Deleted items' : 'Inbox/folder';
  function emailRow(m) {
    const dom = lc(m.from).split('@')[1] || '';
    const internal = dom === 'mochi.local';
    return { Timestamp: m.t, NetworkMessageId: netId(m), InternetMessageId: `<${m.id}.${m.camp || 'x'}@${dom}>`, SenderFromAddress: lc(m.from), SenderFromDomain: dom, SenderDisplayName: m.fromName || '',
      SenderIPv4: m.ip || '10.0.0.10', RecipientEmailAddress: upnOf(m.box), Subject: m.subject, EmailDirection: internal ? 'Intra-org' : 'Inbound',
      DeliveryAction: m.origFolder === 'Junk Email' || (!m.origFolder && m.folder === 'Junk Email') ? 'Junked' : 'Delivered',
      DeliveryLocation: locOf(m.origFolder || (m.folder === 'Deleted Items' ? 'Inbox' : m.folder)), LatestDeliveryLocation: m.deleted ? 'Deleted items' : locOf(m.folder),
      ThreatTypes: m.threatTypes || '', AuthenticationDetails: `{"SPF":"${m.auth && m.auth.spf || 'none'}","DKIM":"${m.auth && m.auth.dkim || 'none'}","DMARC":"${m.auth && m.auth.dmarc || 'none'}"}`,
      UrlCount: (m.links || []).length, AttachmentCount: (m.attach || []).length, _m: m.id };
  }
  function clickRows(w) {
    const out = [];
    for (const m of w.portal.msgs) {
      if (!m.clicked || !(m.links || []).length) continue;
      const dev = SEC.HOME_PC[m.box];
      out.push({ Timestamp: m.clickT || (m.t + 7 * MIN), Url: m.links[0].url, ActionType: m.clickBlocked ? 'ClickBlocked' : 'ClickAllowed', AccountUpn: upnOf(m.box), Workload: 'Email',
        NetworkMessageId: netId(m), IPAddress: (dev && SEC.IP[dev]) || '10.0.0.31', IsClickedThrough: m.clickBlocked ? 0 : 1, _m: m.id });
    }
    return out;
  }
  // Files deleted from DC01's shares (File Explorer) show up as FileDeleted on DC01.
  function shareRows(w) {
    return (w.recycle || []).map(x => fileRow('DC01', x.t, 'FileDeleted', x.file.name, x.folder + '\\' + x.file.name, { user: 'administrator', parent: 'explorer.exe', size: (x.file.size || 0) * 1024 }));
  }
  function rowsOf(w, table) {
    if (table === 'EmailEvents') return w.portal.msgs.map(emailRow);
    if (table === 'UrlClickEvents') return clickRows(w);
    if (table === 'DeviceProcessEvents') return w.hunt.proc.slice();
    if (table === 'DeviceFileEvents') return w.hunt.file.concat(shareRows(w));
    return [];
  }

  // ================================================================
  // KQL (a small, honest subset)
  // ================================================================
  function KErr(msg, hint) { this.message = msg; this.hint = hint || ''; this.kql = true; }
  const kerr = (msg, hint) => { throw new KErr(msg, hint); };
  const SPAN = { d: DAY, h: HOUR, m: MIN, s: 1000, ms: 1 };
  function lex(q) {
    const toks = []; let i = 0;
    const lineCol = at => { const pre = q.slice(0, at).split('\n'); return `[${pre.length},${pre[pre.length - 1].length + 1}]`; };
    while (i < q.length) {
      const c = q[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && q[i + 1] === '/') { while (i < q.length && q[i] !== '\n') i++; continue; }
      const at = i;
      if (c === '"' || c === '\'' || (c === '@' && (q[i + 1] === '"' || q[i + 1] === '\''))) {
        const verb = c === '@'; if (verb) i++;
        const qc = q[i++]; let s = '';
        while (i < q.length && q[i] !== qc && q[i] !== '\n') {
          if (!verb && q[i] === '\\' && i + 1 < q.length) { const n = q[i + 1]; s += n === 'n' ? '\n' : n === 't' ? '\t' : n; i += 2; continue; }
          s += q[i++];
        }
        if (q[i] !== qc) kerr(`Syntax error: the text that starts at line ${lineCol(at)} never ends.`, `Close it with the same quote mark you opened it with: ${qc}. Tip: put @ in front of a string full of backslashes, like @"\\\\DC01\\Office".`);
        i++; toks.push({ t: 'str', v: s, at }); continue;
      }
      let m;
      if ((m = /^(\d+(?:\.\d+)?)(ms|d|h|m|s)?(?![A-Za-z0-9_])/.exec(q.slice(i)))) {
        toks.push(m[2] ? { t: 'span', v: parseFloat(m[1]) * SPAN[m[2]], raw: m[0], at } : { t: 'num', v: parseFloat(m[1]), raw: m[0], at });
        i += m[0].length; continue;
      }
      if ((m = /^[A-Za-z_][A-Za-z0-9_]*(?:-(?:away|rename|reorder))?/.exec(q.slice(i)))) {
        let v = m[0]; i += v.length;
        if ((lc(v) === 'in' || lc(v) === '!in') && q[i] === '~') { v += '~'; i++; }
        toks.push({ t: 'id', v, at }); continue;
      }
      if (c === '!') {
        if (q[i + 1] === '=') { toks.push({ t: 'op', v: '!=', at }); i += 2; continue; }
        if (q[i + 1] === '~') { toks.push({ t: 'op', v: '!~', at }); i += 2; continue; }
        if ((m = /^![A-Za-z_]+~?/.exec(q.slice(i)))) { toks.push({ t: 'op', v: lc(m[0]), at }); i += m[0].length; continue; }
      }
      const two = q.slice(i, i + 2);
      if (['==', '=~', '>=', '<=', '!='].includes(two)) { toks.push({ t: 'op', v: two, at }); i += 2; continue; }
      if ('|(),=<>+-*/'.includes(c)) { toks.push({ t: 'op', v: c, at }); i++; continue; }
      kerr(`Syntax error: Query could not be parsed at '${c}' on line ${lineCol(at)}.`, 'That character doesn\'t mean anything in KQL here.');
    }
    toks.lineCol = lineCol;
    return toks;
  }
  // A cursor over one stage's tokens.
  function cursor(toks, lineCol) {
    let i = 0;
    const C = {
      peek: (k = 0) => toks[i + k] || null,
      next: () => toks[i++] || null,
      done: () => i >= toks.length,
      isOp: (v, k = 0) => { const t = toks[i + k]; return !!t && t.t === 'op' && t.v === v; },
      isKw: (v, k = 0) => { const t = toks[i + k]; return !!t && t.t === 'id' && lc(t.v) === v; },
      accept: v => { if (C.isOp(v)) { i++; return true; } return false; },
      acceptKw: v => { if (C.isKw(v)) { i++; return true; } return false; },
      expect: v => { const t = toks[i]; if (!t || t.t !== 'op' || t.v !== v) C.fail(t, `Expected '${v}'`); i++; return t; },
      fail: (t, why) => kerr(t ? `Syntax error: Query could not be parsed at '${t.raw || t.v}' on line ${lineCol(t.at)}.` : 'Syntax error: the query ends too early.', why || ''),
      end: what => { if (i < toks.length) C.fail(toks[i], `Something extra after ${what}. Each step goes on its own line after a | pipe.`); },
    };
    return C;
  }
  const isNum = v => typeof v === 'number' && !isNaN(v);
  const toCmp = (a, b) => { // make two values comparable: dates as numbers
    if (isNum(a) && typeof b === 'string') { const d = Date.parse(b); if (!isNaN(d)) return [a, d]; }
    if (isNum(b) && typeof a === 'string') { const d = Date.parse(a); if (!isNaN(d)) return [d, b]; }
    return [a, b];
  };
  const str = v => v == null ? '' : Array.isArray(v) ? JSON.stringify(v) : String(v);
  const alnum = ch => !!ch && /[A-Za-z0-9]/.test(ch);
  function hasTerm(hay, needle, cs) {
    const h = cs ? str(hay) : lc(hay), n = cs ? str(needle) : lc(needle);
    if (!n) return true;
    let i = h.indexOf(n);
    while (i >= 0) { if (!(alnum(n[0]) && alnum(h[i - 1])) && !(alnum(n[n.length - 1]) && alnum(h[i + n.length]))) return true; i = h.indexOf(n, i + 1); }
    return false;
  }
  const BIN = {
    '==': (a, b) => { [a, b] = toCmp(a, b); return isNum(a) && isNum(b) ? a === b : str(a) === str(b); },
    '!=': (a, b) => !BIN['=='](a, b),
    '=~': (a, b) => lc(str(a)) === lc(str(b)),
    '!~': (a, b) => lc(str(a)) !== lc(str(b)),
    '<': (a, b) => { [a, b] = toCmp(a, b); return isNum(a) && isNum(b) ? a < b : str(a) < str(b); },
    '>': (a, b) => { [a, b] = toCmp(a, b); return isNum(a) && isNum(b) ? a > b : str(a) > str(b); },
    '<=': (a, b) => !BIN['>'](a, b),
    '>=': (a, b) => !BIN['<'](a, b),
    has: (a, b) => hasTerm(a, b), '!has': (a, b) => !hasTerm(a, b), has_cs: (a, b) => hasTerm(a, b, true), '!has_cs': (a, b) => !hasTerm(a, b, true),
    contains: (a, b) => lc(str(a)).includes(lc(str(b))), '!contains': (a, b) => !lc(str(a)).includes(lc(str(b))),
    contains_cs: (a, b) => str(a).includes(str(b)), '!contains_cs': (a, b) => !str(a).includes(str(b)),
    startswith: (a, b) => lc(str(a)).startsWith(lc(str(b))), '!startswith': (a, b) => !lc(str(a)).startsWith(lc(str(b))),
    endswith: (a, b) => lc(str(a)).endsWith(lc(str(b))), '!endswith': (a, b) => !lc(str(a)).endsWith(lc(str(b))),
  };
  const LISTOPS = {
    in: (a, l) => l.some(b => BIN['=='](a, b)), '!in': (a, l) => !l.some(b => BIN['=='](a, b)),
    'in~': (a, l) => l.some(b => BIN['=~'](a, b)), '!in~': (a, l) => !l.some(b => BIN['=~'](a, b)),
    has_any: (a, l) => l.some(b => hasTerm(a, b)), has_all: (a, l) => l.every(b => hasTerm(a, b)),
  };
  const FUNCS = {
    ago: a => Date.now() - Number(a[0] || 0), now: () => Date.now(), datetime: a => { const d = Date.parse(str(a[0])); return isNaN(d) ? null : d; },
    tolower: a => lc(str(a[0])), toupper: a => str(a[0]).toUpperCase(), tostring: a => str(a[0]), strlen: a => str(a[0]).length,
    isempty: a => a[0] == null || str(a[0]) === '', isnotempty: a => !(a[0] == null || str(a[0]) === ''), not: a => !truthy(a[0]),
    bin: a => { const v = Number(a[0]), s = Number(a[1]) || 1; return Math.floor(v / s) * s; },
    strcat: a => a.map(str).join(''),
  };
  const truthy = v => !!v && v !== 'false';
  // Expressions. cols: the columns that exist at this point. Returns row => value.
  function parseExpr(C, cols) { return parseOr(C, cols); }
  function parseOr(C, cols) {
    let l = parseAnd(C, cols);
    while (C.acceptKw('or')) { const a = l, b = parseAnd(C, cols); l = r => truthy(a(r)) || truthy(b(r)); }
    return l;
  }
  function parseAnd(C, cols) {
    let l = parseCmp(C, cols);
    while (C.acceptKw('and')) { const a = l, b = parseCmp(C, cols); l = r => truthy(a(r)) && truthy(b(r)); }
    return l;
  }
  function parseCmp(C, cols) {
    const left = parseVal(C, cols), t = C.peek();
    if (!t || (t.t === 'op' && [')', ',', '|'].includes(t.v)) || (t.t === 'id' && ['and', 'or', 'by', 'asc', 'desc'].includes(lc(t.v)))) return left;
    if (t.t === 'op' && t.v === '=') kerr(`Syntax error: Query could not be parsed at '=' on line ${C.lc(t.at)}.`, 'To compare, use == (two equals signs). A single = names a new column, like in project or extend.');
    const op = t.t === 'id' ? lc(t.v) : t.v;
    if (LISTOPS[op]) {
      C.next(); C.expect('(');
      const list = []; if (!C.isOp(')')) { do { list.push(parseVal(C, cols)); } while (C.accept(',')); }
      C.expect(')');
      return r => LISTOPS[op](left(r), list.map(f => f(r)));
    }
    if (!BIN[op]) C.fail(t, `'${t.v}' isn't an operator here. Try ==, =~, has, contains, startswith, in (...) or >.`);
    C.next();
    const right = parseVal(C, cols);
    return r => BIN[op](left(r), right(r));
  }
  function parseVal(C, cols) {
    const t = C.next();
    if (!t) C.fail(null);
    if (t.t === 'str') return () => t.v;
    if (t.t === 'num' || t.t === 'span') return () => t.v;
    if (t.t === 'op' && t.v === '(') { const e = parseExpr(C, cols); C.expect(')'); return e; }
    if (t.t === 'op' && t.v === '-' && C.peek() && (C.peek().t === 'num' || C.peek().t === 'span')) { const n = C.next().v; return () => -n; }
    if (t.t === 'id') {
      const name = t.v, k = lc(name);
      if (C.isOp('(')) {
        C.next();
        const args = []; if (!C.isOp(')')) { do { args.push(parseExpr(C, cols)); } while (C.accept(',')); }
        C.expect(')');
        const f = FUNCS[k]; if (!f) kerr(`Unknown function: '${name}'.`, 'This page knows ago(), now(), datetime(), tolower(), toupper(), isempty(), isnotempty(), strlen(), bin() and strcat().');
        return r => f(args.map(a => a(r)));
      }
      if (k === 'true') return () => true;
      if (k === 'false') return () => false;
      if (k === 'not' && C.isOp('(')) return parseVal(C, cols);
      if (!cols.includes(name)) {
        const near = cols.find(c => lc(c) === k);
        kerr(`Failed to resolve scalar expression named '${name}'.`, near ? `Did you mean '${near}'? Column names are case-sensitive.` : 'Check the spelling. The columns you can use are listed on the left under the table.');
      }
      return r => r[name];
    }
    C.fail(t);
  }
  // Split tokens into stages at top-level pipes.
  function stagesOf(toks) {
    const out = [[]]; let depth = 0;
    for (const t of toks) {
      if (t.t === 'op' && t.v === '(') depth++;
      if (t.t === 'op' && t.v === ')') depth--;
      if (t.t === 'op' && t.v === '|' && depth === 0) { out.push([]); continue; }
      out[out.length - 1].push(t);
    }
    return out;
  }
  function colList(C, cols, what) { // plain column names, comma-separated
    const out = [];
    do {
      const t = C.next();
      if (!t || t.t !== 'id') C.fail(t, `${what} needs column names, separated by commas.`);
      if (!cols.includes(t.v)) { const near = cols.find(c => lc(c) === lc(t.v)); kerr(`Failed to resolve scalar expression named '${t.v}'.`, near ? `Did you mean '${near}'? Column names are case-sensitive.` : 'That column isn\'t in the results at this point in the query.'); }
      out.push(t.v);
    } while (C.accept(','));
    return out;
  }
  const AGG = {
    count: { name: () => 'count_', type: 'long', make: () => g => g.length },
    countif: { name: () => 'countif_', type: 'long', make: a => g => g.filter(r => truthy(a(r))).length, expr: true },
    dcount: { name: c => 'dcount_' + c, type: 'long', make: a => g => new Set(g.map(r => str(a(r)))).size },
    make_set: { name: c => 'set_' + c, type: 'dynamic', make: a => g => [...new Set(g.map(r => a(r)))].slice(0, 100) },
    min: { name: c => 'min_' + c, make: a => g => g.reduce((m, r) => { const v = a(r); return m == null || v < m ? v : m; }, null) },
    max: { name: c => 'max_' + c, make: a => g => g.reduce((m, r) => { const v = a(r); return m == null || v > m ? v : m; }, null) },
    sum: { name: c => 'sum_' + c, type: 'long', make: a => g => g.reduce((s, r) => s + (Number(a(r)) || 0), 0) },
  };
  const SKIP_WORDS = 'where filter project project-away project-rename extend summarize sort order top take limit distinct count';

  function exec(w, query, opts) {
    opts = opts || {};
    const q = String(query || '');
    const toks = lex(q);
    const LC = toks.lineCol;
    if (!toks.length) kerr('The query is empty.', 'Start with a table name, like EmailEvents.');
    const stages = stagesOf(toks);
    const first = stages[0];
    if (!first.length) kerr('Syntax error: the query starts with a | pipe.', 'Start with a table name, like EmailEvents, then add | steps.');
    if (first[0].t !== 'id' || !SCHEMA[first[0].v]) {
      const t = first[0], near = t.t === 'id' && TABLES.find(x => lc(x) === lc(t.v));
      if (t.t === 'id' && SKIP_WORDS.split(' ').includes(lc(t.v))) kerr(`Syntax error: Query could not be parsed at '${t.v}' on line ${LC(t.at)}.`, 'A query starts with a table, like DeviceProcessEvents, before the first | pipe.');
      kerr(`Failed to resolve table or column expression named '${t.raw || t.v}'.`, near ? `Did you mean '${near}'? Table names are case-sensitive.` : `Tables you can hunt in: ${TABLES.join(', ')}.`);
    }
    if (first.length > 1) cursor(first.slice(1), LC).fail(first[1], 'Put a | pipe between the table and the next step.');
    const table = first[0].v;
    let cols = colsOf(table), types = Object.fromEntries(SCHEMA[table].map(c => [c[0], c[1]]));
    let rows = rowsOf(w, table);
    if (opts.range && cols.includes('Timestamp')) { const from = Date.now() - opts.range; rows = rows.filter(r => r.Timestamp >= from); }
    let sorted = false;
    for (let si = 1; si < stages.length; si++) {
      const st = stages[si];
      if (!st.length) kerr('Syntax error: there\'s an empty step between two | pipes.', 'Delete the extra |, or add a step like | take 10.');
      const C = cursor(st, LC); C.lc = LC;
      const opT = C.next();
      if (opT.t !== 'id') C.fail(opT, 'Each step after a | starts with an operator, like where, project or summarize.');
      const op = lc(opT.v);
      if (op === 'where' || op === 'filter') {
        if (C.done()) C.fail(null, 'where needs a condition, like where FileName == "cmd.exe".');
        const e = parseExpr(C, cols); C.end('the where condition');
        rows = rows.filter(r => truthy(e(r)));
      } else if (op === 'project') {
        const items = [];
        do {
          const t = C.next(); if (!t || t.t !== 'id') C.fail(t, 'project needs column names, separated by commas.');
          if (C.isOp('=') && !C.isOp('=', 1)) { C.next(); const e = parseExpr(C, cols); items.push({ name: t.v, f: e, type: '' }); }
          else {
            if (!cols.includes(t.v)) { const near = cols.find(c => lc(c) === lc(t.v)); kerr(`Failed to resolve scalar expression named '${t.v}'.`, near ? `Did you mean '${near}'? Column names are case-sensitive.` : 'That column isn\'t in the results at this point in the query.'); }
            items.push({ name: t.v, f: r => r[t.v], type: types[t.v] });
          }
        } while (C.accept(','));
        C.end('the column list');
        rows = rows.map(r => { const o = { _m: r._m, _ms: r._ms }; for (const it of items) o[it.name] = it.f(r); return o; });
        const nt = {}; for (const it of items) nt[it.name] = it.type || (rows.length && isNum(rows[0][it.name]) ? 'long' : 'string');
        cols = items.map(it => it.name); types = nt;
      } else if (op === 'project-away') {
        const away = colList(C, cols, 'project-away'); C.end('the column list');
        cols = cols.filter(c => !away.includes(c));
      } else if (op === 'project-rename') {
        do {
          const nn = C.next(); C.expect('='); const old = colList(C, cols, 'project-rename')[0];
          rows = rows.map(r => { const o = Object.assign({}, r); o[nn.v] = r[old]; delete o[old]; return o; });
          cols = cols.map(c => c === old ? nn.v : c); types[nn.v] = types[old];
        } while (C.accept(','));
        C.end('project-rename');
      } else if (op === 'extend') {
        do {
          const t = C.next(); if (!t || t.t !== 'id') C.fail(t, 'extend needs a new column, like extend Lower = tolower(FileName).');
          C.expect('='); const e = parseExpr(C, cols);
          rows = rows.map(r => Object.assign({}, r, { [t.v]: e(r) }));
          if (!cols.includes(t.v)) cols = cols.concat(t.v);
          types[t.v] = rows.length && isNum(rows[0][t.v]) && rows[0][t.v] > 1e12 ? 'datetime' : rows.length && isNum(rows[0][t.v]) ? 'long' : 'string';
        } while (C.accept(','));
        C.end('extend');
      } else if (op === 'summarize') {
        const aggs = [];
        while (!C.done() && !C.isKw('by')) {
          let alias = null;
          if (C.peek().t === 'id' && C.isOp('=', 1)) { alias = C.next().v; C.next(); }
          const ft = C.next(); if (!ft || ft.t !== 'id' || !C.isOp('(')) C.fail(ft, 'summarize needs an aggregation like count(), dcount(DeviceName) or make_set(FileName).');
          const A = AGG[lc(ft.v)]; if (!A) kerr(`Unknown aggregation: '${ft.v}'.`, 'Try count(), countif(), dcount(), make_set(), min(), max() or sum().');
          C.expect('(');
          let arg = null, argName = '';
          if (!C.isOp(')')) { const at = C.peek(); arg = parseExpr(C, cols); argName = at && at.t === 'id' ? at.v : ''; }
          C.expect(')');
          if (lc(ft.v) !== 'count' && !arg) kerr(`${ft.v}() needs a column, like ${ft.v}(DeviceName).`);
          const name = alias || A.name(argName);
          aggs.push({ name, f: A.make(arg), type: A.type || (argName && types[argName]) || 'string' });
          if (!C.accept(',')) break;
        }
        const keys = [];
        if (C.acceptKw('by')) {
          do {
            let alias = null;
            if (C.peek() && C.peek().t === 'id' && C.isOp('=', 1)) { alias = C.next().v; C.next(); }
            const at = C.peek(), binArg = at && at.t === 'id' && lc(at.v) === 'bin' ? C.peek(2) : null; const e = parseExpr(C, cols);
            const nm = alias || (binArg && binArg.t === 'id' ? binArg.v : at && at.t === 'id' ? at.v : 'Column' + (keys.length + 1));
            keys.push({ name: nm, f: e, type: at && at.t === 'id' && lc(at.v) === 'bin' ? 'datetime' : (at && types[at.v]) || 'string' });
          } while (C.accept(','));
        }
        C.end('summarize');
        if (!aggs.length && !keys.length) kerr('summarize needs something to do.', 'Try: summarize count() by DeviceName');
        const groups = new Map();
        for (const r of rows) { const k = JSON.stringify(keys.map(x => x.f(r))); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
        if (!keys.length && !groups.size) groups.set('[]', []);
        rows = [...groups.entries()].map(([k, g]) => { const o = {}; const kv = JSON.parse(k); keys.forEach((x, i) => { o[x.name] = kv[i]; }); for (const a of aggs) o[a.name] = a.f(g); return o; });
        cols = keys.map(k => k.name).concat(aggs.map(a => a.name));
        types = {}; keys.forEach(k => { types[k.name] = k.type; }); aggs.forEach(a => { types[a.name] = a.type; });
      } else if (op === 'sort' || op === 'order') {
        if (!C.acceptKw('by')) C.fail(C.peek() || opT, `${op} needs "by": ${op} by Timestamp desc`);
        const keys = [];
        do { const c = colList({ next: C.next, accept: () => false, fail: C.fail }, cols, `${op} by`)[0]; const dir = C.acceptKw('asc') ? 1 : (C.acceptKw('desc'), -1); keys.push([c, dir]); } while (C.accept(','));
        C.end(`${op} by`);
        rows = rows.slice().sort((a, b) => { for (const [c, d] of keys) { const x = a[c], y = b[c]; const k = isNum(x) && isNum(y) ? x - y : str(x).localeCompare(str(y), 'en', { numeric: true }); if (k) return k * d; } return 0; });
        sorted = true;
      } else if (op === 'top') {
        const n = C.next(); if (!n || n.t !== 'num') C.fail(n, 'top needs a number: top 10 by Timestamp');
        if (!C.acceptKw('by')) C.fail(C.peek(), 'top needs "by": top 10 by Timestamp desc');
        const c = colList({ next: C.next, accept: () => false, fail: C.fail }, cols, 'top by')[0]; const dir = C.acceptKw('asc') ? 1 : (C.acceptKw('desc'), -1);
        C.end('top');
        rows = rows.slice().sort((a, b) => { const x = a[c], y = b[c]; return (isNum(x) && isNum(y) ? x - y : str(x).localeCompare(str(y))) * dir; }).slice(0, n.v);
        sorted = true;
      } else if (op === 'take' || op === 'limit') {
        const n = C.next(); if (!n || n.t !== 'num') C.fail(n, `${op} needs a number: ${op} 10`);
        C.end(op);
        rows = rows.slice(0, n.v);
      } else if (op === 'distinct') {
        const dc = C.isOp('*') ? (C.next(), cols.slice()) : colList(C, cols, 'distinct'); C.end('distinct');
        const seen = new Set(), out = [];
        for (const r of rows) { const k = JSON.stringify(dc.map(c => r[c])); if (seen.has(k)) continue; seen.add(k); const o = {}; dc.forEach(c => { o[c] = r[c]; }); out.push(o); }
        rows = out; const nt = {}; dc.forEach(c => { nt[c] = types[c]; }); cols = dc; types = nt;
      } else if (op === 'count') {
        C.end('count');
        rows = [{ Count: rows.length }]; cols = ['Count']; types = { Count: 'long' };
      } else {
        const near = SKIP_WORDS.split(' ').find(x => x === op.replace(/s$/, ''));
        kerr(`Syntax error: '${opT.v}' isn't a query operator this hunting page knows.`, near ? `Did you mean '${near}'?` : 'Try where, project, extend, summarize, sort by, top, take, distinct or count.');
      }
    }
    if (!sorted && cols.includes('Timestamp')) rows = rows.slice().sort((a, b) => (b.Timestamp || 0) - (a.Timestamp || 0));
    const total = rows.length, LIMIT = 10000;
    return { ok: true, table, cols, types, rows: rows.slice(0, LIMIT), total, capped: total > LIMIT };
  }
  // Run a query: returns { ok, table, cols, types, rows, total } or { ok:false, err, hint }. opts.range: only rows newer than this many ms.
  function run(w, query, by, opts) {
    ensure(w);
    let r;
    try { r = exec(w, query, opts); } catch (e) { if (e && e.kql) return { ok: false, err: e.message, hint: e.hint }; throw e; }
    SEC.stamp(w, 'hunt:query', 'read', by || 'gui', r.table);
    if (by !== 'check') { w.hunt.recent = [{ t: Date.now(), q: String(query), table: r.table, n: r.total }].concat(w.hunt.recent.filter(x => x.q !== String(query))).slice(0, 12); }
    return r;
  }

  // ---------------- actions ----------------
  const emailKeys = cols => cols.includes('NetworkMessageId') && cols.includes('RecipientEmailAddress');
  const fileKeys = cols => cols.includes('DeviceName') && cols.includes('SHA256');
  const devKeys = cols => cols.includes('DeviceName');
  const msgsFor = (w, keys) => w.portal.msgs.filter(m => keys.some(k => k.NetworkMessageId === netId(m) && lc(k.RecipientEmailAddress) === upnOf(m.box)));
  function logAction(w, kind, target, by, status, detail) {
    const a = { id: 'ac' + (w.hunt.nextAct++), t: Date.now(), kind, target, by: by === 'ps' ? 'Administrator (PowerShell)' : 'Administrator', status: status || 'Completed', detail: detail || '' };
    w.hunt.actions.unshift(a); return a;
  }
  // Soft delete: the email leaves the mailbox, but an admin can still restore it.
  function softDelete(w, keys, by) {
    ensure(w);
    const list = msgsFor(w, keys), todo = list.filter(m => !m.deleted);
    if (!todo.length) return { ok: false, n: 0, already: list.length };
    SEC.softDelete(w, todo, by || 'hunt');
    logAction(w, 'Soft delete email', `${todo.length} email${todo.length === 1 ? '' : 's'}: "${todo[0].subject}"${new Set(todo.map(m => m.subject)).size > 1 ? ' and others' : ''}`, by, 'Completed', todo.map(m => upnOf(m.box)).join(', '));
    return { ok: true, n: todo.length, already: list.length - todo.length };
  }
  const findFile = (w, device, hash) => w.hunt.proc.find(x => x.DeviceName === device && x.SHA256 === hash) || w.hunt.file.find(x => x.DeviceName === device && x.SHA256 === hash) || null;
  const isQuarantined = (w, device, hash) => !!(w.hunt && w.hunt.quar.some(q => q.device === device && q.sha === hash));
  // Stop and quarantine file: Defender stops the program on that device and locks the file away.
  function quarantine(w, device, hash, by) {
    ensure(w);
    const d = SEC.device(w, device); if (!d) return { ok: false, msg: `There's no device called ${device}.` };
    const f = findFile(w, d.name, hash); if (!f) return { ok: false, msg: `${d.name} has no file with that SHA256.` };
    if (f._ms) return { ok: false, msg: `${f.FileName} is a Microsoft-signed Windows file. Defender won't quarantine it (that would break ${d.name}).` };
    if (isQuarantined(w, d.name, hash)) return { ok: false, already: true, file: f.FileName, msg: `${f.FileName} is already quarantined on ${d.name}.` };
    w.hunt.quar.push({ device: d.name, sha: hash, file: f.FileName, path: f.FolderPath, t: Date.now() });
    for (const th of w.hunt.threats) if (th.device === d.name && th.sha === hash) th.running = false;
    w.hunt.file.push(fileRow(d.name, Date.now(), 'FileDeleted', f.FileName, f.FolderPath, { sha: hash, parent: 'MsMpEng.exe', user: 'system', size: 4718592 }));
    SEC.stamp(w, `hunt:quarantine:${d.name}:${lc(f.FileName)}`, 'quarantine', by || 'hunt', f.FileName);
    // On DC01, a file on a share is gone from the share too (quarantine moves it off the disk; it doesn't go to the Recycle Bin).
    const sm = d.name === 'DC01' && /^(D:\\Shares\\[^\\]+)\\(.+)$/.exec(f.FolderPath || '');
    if (sm && w.files && w.files[sm[1]] && w.files[sm[1]].files.some(x => x.name === sm[2])) {
      w.files[sm[1]].files = w.files[sm[1]].files.filter(x => x.name !== sm[2]);
      SEC.stamp(w, 'file:' + sm[1], 'delete', by || 'hunt', sm[2]);
    }
    logAction(w, 'Stop and quarantine file', `${f.FileName} on ${d.name}`, by);
    // Defender's alerts for this file on this device are taken care of now.
    for (const a of w.portal.alerts) if (a.status !== 'Resolved' && a.device === d.name && a.sha === hash) SEC.alertSet(w, a, 'Resolved', by || 'hunt');
    if (!w.hunt.threats.some(th => th.device === d.name && th.running) && d.risk !== 'No known risks' && w.hunt.threats.some(th => th.device === d.name)) d.risk = 'No known risks';
    return { ok: true, file: f.FileName };
  }
  function isolateDevice(w, device, by) {
    const d = SEC.device(w, device); if (!d) return { ok: false, msg: `There's no device called ${device}.` };
    if (d.isolated) return { ok: false, already: true, msg: `${d.name} is already isolated.` };
    SEC.isolate(w, d, true, by || 'hunt');
    logAction(w, 'Isolate device', d.name, by);
    return { ok: true };
  }
  // An email message in the portal model (same shape as sec.js addMsg).
  function addMsg(w, m) {
    const full = Object.assign({ id: 'm' + (w.portal.nextMsg++), camp: '', folder: 'Inbox', fromName: '', replyTo: '', links: [], attach: [], ip: '10.0.0.10',
      auth: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, truth: 'clean', reported: null, verdict: null, clicked: false, deleted: false, body: [] }, m);
    w.portal.msgs.push(full);
    return full;
  }

  // ---------------- side job scenarios (js/side/sc200.js calls these) ----------------
  const FAKE_DOM = 'sugarsupp1y.example', FAKE_FROM = 'billing@sugarsupp1y.example', FAKE_CAMP = 'c-sugar-fake';
  const FAKE_TO = ['dbao', 'jjellybean', 'mmallow', 'bhoneypaw', 'snibbles', 'cchurro'], CLICKERS = ['bhoneypaw', 'snibbles'];
  const MINER_SHA = sha('speedup.exe:coinpaws'), BAT_SHA = sha('SpeedUp.bat:coinpaws');
  const POOL = 'pool.coinpaws.example:4444';
  const VICTIMS = [
    { device: 'LAPTOP-05', user: 'jjellybean', file: 'speedup.exe', dir: 'C:\\Users\\jjellybean\\AppData\\Roaming\\SpeedUp\\', ago: 33.5, alert: true },
    { device: 'OFFICE-PC-01', user: 'dbao', file: 'speedup.exe', dir: 'C:\\Users\\dbao\\AppData\\Roaming\\SpeedUp\\', ago: 27, alert: true },
    { device: 'FRONT-PC-02', user: 'pribbitson', file: 'MochiPOSHelper.exe', dir: 'C:\\Users\\pribbitson\\AppData\\Roaming\\MochiPOS\\', ago: 8, alert: false },
  ];
  const SC = {
    invoice(w) {
      ensure(w);
      const now = Date.now(), t = now - 3 * HOUR - 12 * MIN;
      const body = ['Dear customer,', 'Our records show invoice #88214 (EUR 1,284.50) is now 14 days overdue. A late fee of 15% will be added at 5 PM today.',
        'To avoid the fee, view and pay the invoice through our secure portal. You will need to sign in with your Microsoft 365 account.', 'Kind regards,', 'Accounts Receivable, Sugar Supply Co.'];
      FAKE_TO.filter(s => AD.user(w, s)).forEach((box, i) => {
        const clicked = CLICKERS.includes(box);
        addMsg(w, { camp: FAKE_CAMP, box, from: FAKE_FROM, fromName: 'Sugar Supply Co.', subject: 'Invoice #88214 overdue: pay today to avoid a late fee', t: t + i * 1300, ip: '203.0.113.45',
          helo: 'mail.sugarsupp1y.example', auth: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, truth: 'phish', body,
          links: [{ text: 'View and pay invoice #88214', url: 'https://sugarsupp1y.example/pay/88214' }], clicked, clickT: clicked ? t + (box === 'bhoneypaw' ? 23 : 71) * MIN : 0 });
      });
    },
    miner(w) {
      ensure(w);
      const now = Date.now(), H = w.hunt;
      // Jelly found a "PC speed up" tool and put it on the Office share for everyone.
      const t0 = now - 34 * HOUR;
      H.file.push(fileRow('LAPTOP-05', t0, 'FileCreated', 'SpeedUp.bat', 'C:\\Users\\jjellybean\\Downloads\\SpeedUp.bat', { sha: BAT_SHA, parent: 'msedge.exe', user: 'jjellybean', size: 2140 }));
      H.file.push(fileRow('DC01', t0 + 50 * MIN, 'FileCreated', 'SpeedUp.bat', 'D:\\Shares\\Office\\SpeedUp.bat', { sha: BAT_SHA, parent: 'System', user: 'jjellybean', size: 2140, ms: false }));
      const off = w.files && w.files['D:\\Shares\\Office'];
      if (off && !off.files.some(f => f.name === 'SpeedUp.bat')) off.files.push({ name: 'SpeedUp.bat', size: 3, t: t0 + 50 * MIN });
      addMsg(w, { camp: 'c-speedup-tip', box: 'dbao', from: 'jjellybean@mochi.local', fromName: 'Jelly Jellybean', subject: 'PC slow? Try this!', t: t0 + 55 * MIN, body: ['Hi all!', 'My laptop was SO slow, so I found a free speed up tool. It works! I put it on the Office share: just double-click SpeedUp.bat.', 'Jelly'] });
      addMsg(w, { camp: 'c-speedup-tip', box: 'pribbitson', from: 'jjellybean@mochi.local', fromName: 'Jelly Jellybean', subject: 'PC slow? Try this!', t: t0 + 55 * MIN, body: ['Hi all!', 'My laptop was SO slow, so I found a free speed up tool. It works! I put it on the Office share: just double-click SpeedUp.bat.', 'Jelly'] });
      for (const v of VICTIMS) {
        const path = v.dir + v.file, t = now - v.ago * HOUR;
        const fromShare = v.device !== 'LAPTOP-05';
        const batPath = fromShare ? '\\\\DC01\\Office\\SpeedUp.bat' : 'C:\\Users\\jjellybean\\Downloads\\SpeedUp.bat';
        const cmdline = `"${path}" --background --cpu-max-threads-hint=90 -o stratum+tcp://${POOL}`;
        H.proc.push(procRow(v.device, t, v.user, 'cmd', { cmd: `C:\\Windows\\system32\\cmd.exe /c ""${batPath}" "` }));
        H.file.push(fileRow(v.device, t + 4000, 'FileCreated', v.file, path, { sha: MINER_SHA, parent: 'cmd.exe', user: v.user, size: 4718592 }));
        H.proc.push(procRow(v.device, t + 9000, v.user, 'schtasks', { cmd: `schtasks /create /tn "${v.file === 'speedup.exe' ? 'SpeedUp Helper' : 'MochiPOS Helper'}" /tr "${path}" /sc onlogon /f` }));
        H.proc.push(procRow(v.device, t + 12000, v.user, v.file, { name: v.file, path, cmd: cmdline, parent: 'cmd.exe', sha: MINER_SHA, ms: false }));
        // the scheduled task starts it again at every sign-in (and every few hours here)
        for (let tt = t + 3 * HOUR; tt < now - 15 * MIN; tt += 3 * HOUR + ((tt / MIN) % 37) * MIN) H.proc.push(procRow(v.device, tt, v.user, v.file, { name: v.file, path, cmd: cmdline, parent: 'svchost.exe', sha: MINER_SHA, ms: false }));
        H.threats.push({ device: v.device, file: v.file, path, sha: MINER_SHA, running: true });
        if (v.alert) {
          const d = SEC.device(w, v.device); if (d) d.risk = 'Medium';
          SEC.addAlert(w, { severity: 'Medium', category: 'Malware', title: '\'CoinMiner\' malware was detected', device: v.device, user: v.user, camp: 'miner', sha: MINER_SHA, t: t + 40 * MIN,
            story: [`${v.user} ran ${batPath}`, `${v.file} was copied to ${v.dir}`, `${v.file} connected to ${POOL}, a cryptocurrency mining pool`, `File: ${v.file}  SHA256: ${MINER_SHA}`,
              'Automated investigation is waiting for an analyst: the file keeps coming back at every sign-in.'] });
        }
      }
    },
  };

  window.HUNT = {
    SCHEMA, TABLES, colsOf, typeOf, seed, ensure, run, exec, rowsOf, netId, sha, hexOf,
    emailKeys, fileKeys, devKeys, msgsFor, softDelete, quarantine, isQuarantined, isolateDevice, findFile, addMsg,
    SC, FAKE_DOM, FAKE_FROM, FAKE_CAMP, FAKE_TO, CLICKERS, MINER_SHA, BAT_SHA, POOL, VICTIMS,
  };
})();
