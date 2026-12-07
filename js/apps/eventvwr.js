// eventvwr.js: Event Viewer (eventvwr.msc) on DC01, made to look and work like the real console on
// Windows Server 2025: console tree, the event list with its preview pane, the Actions pane, Event Properties,
// Filter Current Log, Find, Clear Log and the Overview and Summary page. All data comes from sec.js (SEC.eventsOf / SEC.evInfo).
// onOpen(arg): arg is a log name ('Security', 'System', 'Directory Service', ...) to select that log.
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = s => encodeURIComponent(s), dec = s => decodeURIComponent(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lc = s => String(s ?? '').toLowerCase();
  const svg = (inner, vb) => `<svg viewBox="0 0 ${vb || 16} ${vb || 16}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const num = n => Number(n).toLocaleString('en-US');
  const pad = n => String(n).padStart(2, '0');
  const HOUR = 3600000, DAY = 86400000;
  const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

  function fmtDT(t) { const d = new Date(t); let h = d.getHours(); const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${ap}`; }
  function fmtLong(t) { return new Date(t).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + ' ' + fmtDT(t).split(' ').slice(1).join(' '); }
  const isoT = e => new Date(e.t).toISOString().slice(0, 23) + String((e.r * 7919) % 10000).padStart(4, '0') + 'Z';
  function fmtSize(b) { if (!b) return '0 Bytes'; if (b < 1048576) return Math.round(b / 1024) + ' KB'; return (b / 1048576).toFixed(2) + ' MB'; }

  // ---------- icons ----------
  const FOLDER = '<path d="M1 3.2c0-.4.3-.7.7-.7h4.1l1.4 1.5h7.1c.4 0 .7.3.7.7v8.6c0 .4-.3.7-.7.7H1.7c-.4 0-.7-.3-.7-.7z" fill="#dfa52c"/><path d="M1 5.8h14v7.5c0 .4-.3.7-.7.7H1.7c-.4 0-.7-.3-.7-.7z" fill="#ffd45e"/><path d="M1 5.8h14" stroke="#f0bd3c" stroke-width=".6"/>';
  const LOGI = '<rect x="2.5" y="1.5" width="11" height="13" rx=".8" fill="#fff" stroke="#6b7a8c"/><rect x="2.5" y="1.5" width="11" height="3" rx=".8" fill="#4a7fc1"/><path d="M4.5 7h7M4.5 9h7M4.5 11h5" stroke="#9aa7b5"/>';
  const FUNNEL = '<path d="M7.6 8.2h7.8l-3 3.3v2.9l-1.8.9v-3.8z" fill="#fff" stroke="#2a64b4" stroke-width=".9" stroke-linejoin="round"/>';
  const EVBOOK = '<rect x="1.5" y="1.5" width="10" height="12.5" rx=".8" fill="#fff" stroke="#6b7a8c"/><rect x="1.5" y="1.5" width="10" height="3" rx=".8" fill="#2f6fbf"/><path d="M3.5 7h6M3.5 9h6M3.5 11h4" stroke="#9aa7b5"/><path d="M11.6 7.3l4 7.2H7.6z" fill="#ffc83d" stroke="#a37400" stroke-width=".6" stroke-linejoin="round"/><path d="M11.6 9.9v2.2" stroke="#1b1b1b" stroke-width="1.1"/><circle cx="11.6" cy="13.3" r=".55" fill="#1b1b1b"/>';
  const ICON = {
    root: svg(EVBOOK), folder: svg(FOLDER), cvfolder: svg(FOLDER + FUNNEL), cview: svg(LOGI + FUNNEL), log: svg(LOGI),
    subs: svg('<rect x="1" y="2.5" width="8" height="6" rx=".5" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".7"/><rect x="7" y="8" width="8" height="6" rx=".5" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".7"/><path d="M10.5 3.5h2.5v3M3 10v2.5h2.5" stroke="#1f7a33" stroke-width="1.2" fill="none"/>'),
    Information: svg('<circle cx="8" cy="8" r="7" fill="#1e6fd0"/><circle cx="8" cy="4.6" r="1.1" fill="#fff"/><path d="M8 7v5" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>'),
    Warning: svg('<path d="M8 1.2l7.2 13H.8z" fill="#ffc83d" stroke="#a37400" stroke-width=".7" stroke-linejoin="round"/><path d="M8 5.6v4.4" stroke="#1b1b1b" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="12.1" r=".95" fill="#1b1b1b"/>'),
    Error: svg('<circle cx="8" cy="8" r="7" fill="#d13438"/><path d="M8 4v5" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="11.6" r="1.05" fill="#fff"/>'),
    Critical: svg('<circle cx="8" cy="8" r="7" fill="#a4262c"/><path d="M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>'),
    Verbose: svg('<circle cx="8" cy="8" r="7" fill="#7a8794"/><circle cx="8" cy="4.6" r="1.1" fill="#fff"/><path d="M8 7v5" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>'),
    key: svg('<circle cx="5" cy="8" r="3.4" fill="#f2c94c" stroke="#9a7410" stroke-width=".8"/><circle cx="4.2" cy="8" r="1" fill="#fff" stroke="#9a7410" stroke-width=".5"/><path d="M8.3 7.1h6.4v1.8h-1.2v1.9h-1.5V8.9h-1v1.4H9.5V8.9H8.3z" fill="#f2c94c" stroke="#9a7410" stroke-width=".6" stroke-linejoin="round"/>'),
    lock: svg('<path d="M5 7.2V5.3a3 3 0 0 1 6 0v1.9" fill="none" stroke="#6b7a8c" stroke-width="1.5"/><rect x="3" y="7" width="10" height="7.6" rx="1" fill="#f2c94c" stroke="#9a7410" stroke-width=".8"/><circle cx="8" cy="10.2" r="1.1" fill="#7a5a00"/><path d="M8 10.8v1.9" stroke="#7a5a00" stroke-width="1"/>'),
  };
  const CHEV_R = svg('<path d="M6 4l4 4-4 4" stroke="currentColor" fill="none" stroke-width="1.1"/>');
  const CHEV_D = svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.1"/>');
  const UP = svg('<path d="M4 10l4-4 4 4" stroke="currentColor" fill="none"/>'), DOWN = svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none"/>');
  const XSVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M.8.8l8.4 8.4M9.2.8L.8 9.2" stroke="currentColor" stroke-width="1"/></svg>';
  const TI = {
    back: svg('<path d="M13.2 8H3.6M7.4 4.1L3.5 8l3.9 3.9" stroke="#2364aa" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    fwd: svg('<path d="M2.8 8h9.6M8.6 4.1L12.5 8l-3.9 3.9" stroke="#2364aa" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    up: svg(FOLDER + '<path d="M11.4 13V6.6M8.8 9l2.6-2.6L14 9" stroke="#1f7a33" stroke-width="1.5" fill="none"/>'),
    tree: svg('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#56636f"/><rect x="1.5" y="2.5" width="13" height="2.2" fill="#4f86cf"/><rect x="2.6" y="5.6" width="3.8" height="7" fill="#cfe2f7"/><path d="M3.3 7h2.4M3.3 8.6h2.4M3.3 10.2h2.4" stroke="#4f86cf" stroke-width=".7"/>'),
    props: svg('<rect x="3" y="1.5" width="10" height="13" fill="#fff" stroke="#56636f"/><path d="M5 4.5h6M5 7h6M5 9.5h6M5 12h3.5" stroke="#4f86cf"/>'),
    help: svg('<rect x="2.5" y="1.5" width="11" height="13" rx="1" fill="#2f6fbf"/><path d="M6 6.2a2 2 0 1 1 2.7 1.9c-.5.2-.7.5-.7 1v.6" stroke="#fff" stroke-width="1.3" fill="none"/><circle cx="8" cy="11.7" r=".85" fill="#fff"/>'),
    act: svg('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#56636f"/><rect x="1.5" y="2.5" width="13" height="2.2" fill="#4f86cf"/><rect x="9.6" y="5.6" width="3.8" height="7" fill="#cfe2f7"/><path d="M10.3 7h2.4M10.3 8.6h2.4M10.3 10.2h2.4" stroke="#4f86cf" stroke-width=".7"/>'),
  };
  const AI = { // Actions pane icons
    open: svg(FOLDER + '<path d="M9 12.5l3-3 3 3M12 9.5v5.5" stroke="#1f7a33" stroke-width="1.3" fill="none"/>'),
    cview: svg(LOGI + '<path d="M12.6.6l.95 2 2.15.25-1.6 1.45.45 2.1-1.95-1.1-1.95 1.1.45-2.1-1.6-1.45 2.15-.25z" fill="#f7b500" stroke="#a87800" stroke-width=".45"/>'),
    import: svg(LOGI + '<path d="M9 12h6M12.5 9.5L15 12l-2.5 2.5" stroke="#1f7a33" stroke-width="1.3" fill="none"/>'),
    clear: svg(LOGI + '<path d="M9.3 9.3l5.4 5.4M14.7 9.3l-5.4 5.4" stroke="#d13438" stroke-width="1.8" stroke-linecap="round"/>'),
    filter: svg('<path d="M1.5 2.5h13l-5 6v4.8l-3 1.7V8.5z" fill="#fff" stroke="#2a64b4" stroke-linejoin="round"/><path d="M3.5 3.5h9" stroke="#4f86cf"/>'),
    clearfilter: svg('<path d="M1.5 2.5h11l-4.2 5v4.2l-2.6 1.5V7.5z" fill="#fff" stroke="#2a64b4" stroke-linejoin="round"/><path d="M10.4 10.4l4.2 4.2M14.6 10.4l-4.2 4.2" stroke="#d13438" stroke-width="1.6" stroke-linecap="round"/>'),
    props: TI.props,
    find: svg('<rect x="1.5" y="5" width="5.2" height="8" rx="2.2" fill="#56636f"/><rect x="9.3" y="5" width="5.2" height="8" rx="2.2" fill="#56636f"/><rect x="5.5" y="6.5" width="5" height="3" fill="#56636f"/><circle cx="4.1" cy="10.6" r="1.6" fill="#9fd0ff"/><circle cx="11.9" cy="10.6" r="1.6" fill="#9fd0ff"/><rect x="3" y="2.5" width="2.4" height="3" fill="#56636f"/><rect x="10.6" y="2.5" width="2.4" height="3" fill="#56636f"/>'),
    save: svg('<rect x="2" y="2" width="12" height="12" rx="1" fill="#2f6fbf"/><rect x="4.5" y="2" width="7" height="4.5" fill="#fff"/><rect x="9" y="2.8" width="1.6" height="2.8" fill="#2f6fbf"/><rect x="4" y="9" width="8" height="5" fill="#e7eef8"/>'),
    task: svg('<rect x="1.5" y="2.5" width="12" height="11" rx="1" fill="#fff" stroke="#56636f"/><rect x="1.5" y="2.5" width="12" height="3" fill="#d13438"/><circle cx="11.5" cy="11.5" r="3.8" fill="#fff" stroke="#2364aa"/><path d="M11.5 9.6v2h1.6" stroke="#2364aa" fill="none"/>'),
    view: svg('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#56636f"/><rect x="1.5" y="2.5" width="13" height="2.2" fill="#4f86cf"/>'),
    refresh: svg('<path d="M13 8.2a5 5 0 1 1-1.6-3.8" stroke="#1f7a33" stroke-width="1.6" fill="none"/><path d="M12.8 1.6v3.6H9.2" fill="none" stroke="#1f7a33" stroke-width="1.6"/>'),
    help: TI.help,
    evprops: svg(LOGI + '<rect x="8.5" y="8.5" width="6.5" height="6.5" fill="#fff" stroke="#56636f" stroke-width=".8"/><path d="M9.8 10.4h4M9.8 12h4M9.8 13.6h2.4" stroke="#4f86cf" stroke-width=".7"/>'),
    copy: svg('<rect x="1.5" y="1.5" width="8" height="10" fill="#fff" stroke="#56636f"/><rect x="6.5" y="4.5" width="8" height="10" fill="#fff" stroke="#56636f"/><path d="M8.3 7.5h4.4M8.3 9.5h4.4M8.3 11.5h3" stroke="#4f86cf" stroke-width=".8"/>'),
    connect: svg('<rect x="1" y="2" width="11.4" height="8.4" rx=".6" fill="#e3e9ef" stroke="#56636f" stroke-width=".7"/><rect x="2.1" y="3.1" width="9.2" height="6.2" fill="#3f9be8"/><path d="M5.2 10.4v1.8h3v-1.8" fill="#a3aeb9"/><path d="M3.8 12.8h5.8" stroke="#56636f" stroke-width="1.1"/><path d="M12 9.5l3 2.5-3 2.5" stroke="#1f7a33" stroke-width="1.3" fill="none"/>'),
    del: svg('<path d="M4 4l8 8M12 4l-8 8" stroke="#d13438" stroke-width="2.3" stroke-linecap="round"/>'),
    subs: ICON.subs,
  };
  const MBI = {
    err: svg('<circle cx="16" cy="16" r="14" fill="#d13438"/><path d="M11 11l10 10M21 11L11 21" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>', 32),
    warn: svg('<path d="M16 3.5L29.5 27.5h-27z" fill="#ffc83d" stroke="#b38600" stroke-linejoin="round"/><path d="M16 11.5v8.5" stroke="#1b1b1b" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="23.6" r="1.6" fill="#1b1b1b"/>', 32),
    info: svg('<circle cx="16" cy="16" r="14" fill="#0067c0"/><circle cx="16" cy="9.6" r="1.9" fill="#fff"/><path d="M16 14v10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>', 32),
  };
  const APPICON = '<svg viewBox="0 0 32 32"><rect x="3" y="3" width="21" height="26" rx="2" fill="#fff" stroke="#6b7a8c"/><rect x="3" y="3" width="21" height="6.5" rx="2" fill="#2f6fbf"/><rect x="3" y="7" width="21" height="2.5" fill="#2f6fbf"/><path d="M7 13.5h13M7 17.5h13M7 21.5h8" stroke="#9aa7b5" stroke-width="1.6" stroke-linecap="round"/><path d="M23 15.5l7.6 13.3H15.4z" fill="#ffc83d" stroke="#a37400" stroke-linejoin="round"/><path d="M23 19.8v4.6" stroke="#1b1b1b" stroke-width="2" stroke-linecap="round"/><circle cx="23" cy="26.6" r="1.1" fill="#1b1b1b"/></svg>';

  // ---------- what the event data looks like in Details (XML) ----------
  const SRCNAME = { 'Microsoft-Windows-Security-Auditing': 'Microsoft Windows security auditing.', 'Microsoft-Windows-Eventlog': 'Eventlog', 'Microsoft-Windows-DNS-Client': 'DNS Client Events',
    'Microsoft-Windows-Kernel-General': 'Kernel-General', 'Microsoft-Windows-Security-SPP': 'Security-SPP', 'Microsoft-Windows-DNS-Server-Service': 'DNS-Server-Service' };
  const srcName = s => SRCNAME[s] || s;
  const PGUID = { 'Microsoft-Windows-Security-Auditing': '{54849625-5478-4994-a5ba-3e3b0328c30d}', 'Microsoft-Windows-Eventlog': '{fc65ddd8-d6ef-4962-83d5-6e5cfe9ce148}',
    'Service Control Manager': '{555908d1-a6d7-4695-8e1e-26931d2012f4}', 'Microsoft-Windows-DNS-Client': '{1c95126e-7eea-49a9-a3fe-a378b03ddb4d}', 'Microsoft-Windows-Kernel-General': '{a68ca8b7-004f-d7b6-a698-07e2de0f1f5d}',
    'Microsoft-Windows-DNS-Server-Service': '{71a551f5-c893-4849-886b-b5ec8502641e}', 'Microsoft-Windows-Security-SPP': '{e23b33b0-c8c9-472c-a5f9-f2bdfea0f156}', 'ActiveDirectory_DomainService': '{0e8478c5-3605-4e8c-8497-1e730c959516}' };
  const TASKN = { 'Logon': 12544, 'Logoff': 12545, 'Special Logon': 12548, 'Credential Validation': 14336, 'User Account Management': 13824, 'Security Group Management': 13826, 'Log clear': 104,
    'None': 0, '(1014)': 1014, '(100)': 100, 'Field Engineering': 16, 'LDAP Interface': 16, 'Engine Lifecycle': 4 };
  const KWHEX = { 'Audit Success': '0x8020000000000000', 'Audit Failure': '0x8010000000000000', 'Classic': '0x80000000000000' };
  const LVLN = { Critical: 1, Error: 2, Warning: 3, Information: 4, Verbose: 5 };
  const LVL_ORDER = ['Critical', 'Error', 'Warning', 'Information', 'Verbose'];

  function eventData(w, i) { // [[Name|null, value]] like the real EventData
    const d = i.data || {}, A = window.AD;
    const base = w.sidBase || 'S-1-5-21-3141592653-2718281828-1618033988';
    const sid = n => { if (!n || n === '-') return 'S-1-0-0'; if (n === 'SYSTEM' || /\$$/.test(n)) return 'S-1-5-18'; if (lc(n) === 'administrator') return base + '-500'; const u = A && A.user && A.user(w, n); return u && u.sid ? u.sid : base + '-' + (1100 + hash(lc(n)) % 800); };
    const gsid = g => { const x = A && A.findGroup && A.findGroup(w, g); return x && x.sid ? x.sid : (g === 'Administrators' ? 'S-1-5-32-544' : base + '-' + (500 + hash(g) % 100)); };
    const lid = v => lc(v || '0x8a41f2');
    const subj = (n, l) => [['SubjectUserSid', sid(n)], ['SubjectUserName', n || '-'], ['SubjectDomainName', n ? 'MOCHI' : '-'], ['SubjectLogonId', lid(l)]];
    const target = () => [['TargetUserName', d.user], ['TargetDomainName', 'MOCHI'], ['TargetSid', sid(d.user)]];
    switch (i.id) {
      case 4624: return [['SubjectUserSid', d.subj ? sid(d.subj) : 'S-1-0-0'], ['SubjectUserName', d.subj || '-'], ['SubjectDomainName', d.subj ? 'MOCHI' : '-'], ['SubjectLogonId', '0x0'], ['TargetUserSid', sid(d.user)], ['TargetUserName', d.user],
        ['TargetDomainName', 'MOCHI'], ['TargetLogonId', lid(d.lid || '0x3E7A21')], ['LogonType', d.type || 3], ['LogonProcessName', d.type === 10 ? 'User32 ' : 'Kerberos'], ['AuthenticationPackageName', d.type === 10 ? 'Negotiate' : 'Kerberos'],
        ['WorkstationName', d.ws || '-'], ['LogonGuid', '{00000000-0000-0000-0000-000000000000}'], ['TransmittedServices', '-'], ['LmPackageName', '-'], ['KeyLength', 0], ['ProcessId', '0x0'], ['ProcessName', '-'],
        ['IpAddress', d.ip || '-'], ['IpPort', d.port || 0], ['ImpersonationLevel', '%%1833'], ['RestrictedAdminMode', '-'], ['TargetOutboundUserName', '-'], ['TargetOutboundDomainName', '-'], ['VirtualAccount', '%%1843'], ['TargetLinkedLogonId', '0x0'], ['ElevatedToken', d.admin ? '%%1842' : '%%1843']];
      case 4625: { const locked = d.sub === '0xC0000234';
        return [['SubjectUserSid', 'S-1-0-0'], ['SubjectUserName', '-'], ['SubjectDomainName', '-'], ['SubjectLogonId', '0x0'], ['TargetUserSid', 'S-1-0-0'], ['TargetUserName', d.user], ['TargetDomainName', d.domain || 'MOCHI'],
          ['Status', locked ? '0xc0000234' : '0xc000006d'], ['FailureReason', locked ? '%%2307' : '%%2313'], ['SubStatus', lc(d.sub || '0xC000006A')], ['LogonType', d.type || 3], ['LogonProcessName', 'NtLmSsp '], ['AuthenticationPackageName', 'NTLM'],
          ['WorkstationName', d.ws || '-'], ['TransmittedServices', '-'], ['LmPackageName', '-'], ['KeyLength', 0], ['ProcessId', '0x0'], ['ProcessName', '-'], ['IpAddress', d.ip || '-'], ['IpPort', d.port || 0]]; }
      case 4634: return [['TargetUserSid', sid(d.user)], ['TargetUserName', d.user], ['TargetDomainName', 'MOCHI'], ['TargetLogonId', lid(d.lid || '0x3E7A21')], ['LogonType', d.type || 3]];
      case 4672: return subj(d.user, d.lid || '0x3E7A21').concat([['PrivilegeList', 'SeSecurityPrivilege\n\t\t\tSeBackupPrivilege\n\t\t\tSeRestorePrivilege\n\t\t\tSeTakeOwnershipPrivilege\n\t\t\tSeDebugPrivilege\n\t\t\tSeSystemEnvironmentPrivilege\n\t\t\tSeLoadDriverPrivilege\n\t\t\tSeImpersonatePrivilege\n\t\t\tSeEnableDelegationPrivilege']]);
      case 4776: return [['PackageName', 'MICROSOFT_AUTHENTICATION_PACKAGE_V1_0'], ['TargetUserName', d.user], ['Workstation', d.ws || '-'], ['Status', d.err || '0x0']];
      case 4740: return [['TargetUserName', d.user], ['TargetDomainName', d.caller], ['TargetSid', sid(d.user)], ['SubjectUserSid', 'S-1-5-18'], ['SubjectUserName', 'DC01$'], ['SubjectDomainName', 'MOCHI'], ['SubjectLogonId', '0x3e7']];
      case 4767: case 4722: case 4724: case 4725: return target().concat(subj(d.subj, d.lid || (i.id === 4767 || i.id === 4725 ? '0x41A2C' : '0x8A41F2')));
      case 4720: return target().concat(subj(d.subj, d.lid), [['PrivilegeList', '-'], ['SamAccountName', d.user], ['DisplayName', '%%1793'], ['UserPrincipalName', '-'], ['HomeDirectory', '%%1793'], ['HomePath', '%%1793'],
        ['ScriptPath', '%%1793'], ['ProfilePath', '%%1793'], ['UserWorkstations', '%%1793'], ['PasswordLastSet', '%%1794'], ['AccountExpires', '%%1794'], ['PrimaryGroupId', 513], ['AllowedToDelegateTo', '-'],
        ['OldUacValue', '0x0'], ['NewUacValue', '0x15'], ['UserAccountControl', '\n\t\t%%2080\n\t\t%%2082\n\t\t%%2084'], ['UserParameters', '%%1793'], ['SidHistory', '-'], ['LogonHours', '%%1797']]);
      case 4728: case 4732: return [['MemberName', i.id === 4728 ? (d.memberDn || `CN=${d.user},CN=Users,DC=mochi,DC=local`) : '-'], ['MemberSid', sid(d.user)], ['TargetUserName', d.group], ['TargetDomainName', i.id === 4732 ? 'Builtin' : 'MOCHI'],
        ['TargetSid', gsid(d.group)]].concat(subj(d.subj, d.lid), [['PrivilegeList', '-']]);
      case 7036: return [['param1', d.svc], ['param2', d.state || 'running']];
      case 7045: return [['ServiceName', d.svc], ['ImagePath', d.file], ['ServiceType', 'user mode service'], ['StartType', 'auto start'], ['AccountName', 'LocalSystem']];
      case 1014: return [['QueryName', d.name || 'wpad.mochi.local'], ['AddressLength', 128]];
      case 6013: return [[null, ''], [null, ''], [null, ''], [null, ''], [null, d.secs || 864213], [null, 60], [null, '0 Coordinated Universal Time']];
      default: return [[null, i.message]];
    }
  }
  const X = (tag, attrs, kids, text) => ({ tag, attrs: attrs || [], kids: kids || [], text });
  function xmlTree(w, e, i) {
    const lvl = i.log === 'Security' && i.level === 'Information' ? 0 : (LVLN[i.level] || 4);
    const prov = [['Name', i.source]];
    if (PGUID[i.source]) prov.push(['Guid', PGUID[i.source]]);
    if (i.source === 'Service Control Manager') prov.push(['EventSourceName', 'Service Control Manager']);
    const pid = i.log === 'Security' ? (i.id === 1102 ? 1544 : 784) : i.source === 'Service Control Manager' ? 812 : 4;
    const sys = X('System', [], [
      X('Provider', prov), X('EventID', i.source === 'Service Control Manager' ? [['Qualifiers', '16384']] : [], null, String(i.id)), X('Version', [], null, i.id === 4624 ? '3' : '0'),
      X('Level', [], null, String(lvl)), X('Task', [], null, String(TASKN[i.task] ?? 0)), X('Opcode', [], null, '0'), X('Keywords', [], null, KWHEX[i.keywords] || '0x80000000000000'),
      X('TimeCreated', [['SystemTime', isoT(e)]]), X('EventRecordID', [], null, String(i.record)), X('Correlation'), X('Execution', [['ProcessID', String(pid)], ['ThreadID', String(900 + (i.record * 37) % 6000)]]),
      X('Channel', [], null, i.log), X('Computer', [], null, i.computer), X('Security', i.log !== 'Security' && i.id === 7045 ? [['UserID', 'S-1-5-18']] : []),
    ]);
    let body;
    if (i.id === 1102) {
      const s = eventData(w, Object.assign({}, i, { id: 4722, data: { subj: i.data.subj || 'Administrator', user: '-' } })).slice(3);
      body = X('UserData', [], [X('LogFileCleared', [['xmlns', 'http://manifests.microsoft.com/win/2004/08/windows/eventlog']], s.map(([n, v]) => X(n, [], null, String(v))))]);
    } else body = X('EventData', [], eventData(w, i).map(([n, v]) => X('Data', n == null ? [] : [['Name', n]], null, String(v ?? ''))));
    return X('Event', [['xmlns', 'http://schemas.microsoft.com/win/2004/08/events/event']], [sys, body]);
  }
  const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function xmlText(n, ind) {
    ind = ind || '';
    const at = n.attrs.map(([k, v]) => ` ${k}="${xesc(v)}"`).join('');
    if (!n.kids.length && (n.text == null || n.text === '')) return `${ind}<${n.tag}${at} />`;
    if (!n.kids.length) return `${ind}<${n.tag}${at}>${xesc(n.text)}</${n.tag}>`;
    return `${ind}<${n.tag}${at}>\n${n.kids.map(k => xmlText(k, ind + '  ')).join('\n')}\n${ind}</${n.tag}>`;
  }
  function xmlHTML(n) { // looks like the browser's XML view inside Event Viewer
    const b = s => `<span class="xb">${s}</span>`;
    const at = n.attrs.map(([k, v]) => ` <span class="xa">${esc(k)}</span>${b('="')}<span class="xv">${esc(v)}</span>${b('"')}`).join('');
    const open = `${b('&lt;')}<span class="xe">${esc(n.tag)}</span>${at}`;
    if (!n.kids.length && (n.text == null || n.text === '')) return `<div class="xn"><span class="xm"></span>${open}${b(' /&gt;')}</div>`;
    if (!n.kids.length) return `<div class="xn"><span class="xm"></span>${open}${b('&gt;')}<span class="xt">${esc(n.text)}</span>${b('&lt;/')}<span class="xe">${esc(n.tag)}</span>${b('&gt;')}</div>`;
    return `<div class="xn"><span class="xm">-</span>${open}${b('&gt;')}<div class="xk">${n.kids.map(xmlHTML).join('')}</div><span class="xm"></span>${b('&lt;/')}<span class="xe">${esc(n.tag)}</span>${b('&gt;')}</div>`;
  }
  function detailsText(w, e, i) {
    const L = (k, v) => (k + ':').padEnd(15) + v;
    return [L('Log Name', i.log), L('Source', i.source), L('Date', fmtDT(i.t)), L('Event ID', i.id), L('Task Category', i.task), L('Level', i.level), L('Keywords', i.keywords), L('User', i.user), L('Computer', i.computer),
      'Description:', i.message, 'Event Xml:', xmlText(xmlTree(w, e, i))].join('\n').replace(/\r?\n/g, '\r\n');
  }
  function copyToClipboard(s) {
    const fallback = () => { const a = document.activeElement, ta = document.createElement('textarea'); ta.value = s; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (err) { /* ignore */ } ta.remove(); if (a && a.focus) a.focus({ preventScroll: true }); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(s).catch(fallback); return; } } catch (err) { /* ignore */ }
    fallback();
  }

  // ---------- the console tree ----------
  const CV = {
    'cv:adds': { name: 'Active Directory Domain Services', logs: ['Directory Service', 'Active Directory Web Services', 'DFS Replication'], desc: 'Events from the Active Directory Domain Services role.' },
    'cv:dns': { name: 'DNS Server', logs: ['DNS Server'], desc: 'Events from the DNS Server role.' },
    'cv:admin': { name: 'Administrative Events', logs: null, levels: ['Critical', 'Error', 'Warning'], desc: 'Critical, Error and Warning events from all administrative logs.' },
  };
  const NAMES = { root: 'Event Viewer (Local)', cv: 'Custom Views', 'cv:roles': 'Server Roles', wl: 'Windows Logs', as: 'Applications and Services Logs', subs: 'Subscriptions' };
  const allLogs = () => SEC.LOGS.windows.concat(SEC.LOGS.services);
  function kidsOf(k) {
    if (k === 'root') return ['cv', 'wl', 'as', 'subs'];
    if (k === 'cv') return ['cv:roles', 'cv:admin'];
    if (k === 'cv:roles') return ['cv:adds', 'cv:dns'];
    if (k === 'wl') return SEC.LOGS.windows.map(l => 'log:' + l);
    if (k === 'as') return SEC.LOGS.services.map(l => 'log:' + l);
    return [];
  }
  function parentOf(k) {
    if (k === 'root') return null;
    if (['cv', 'wl', 'as', 'subs'].includes(k)) return 'root';
    if (k === 'cv:roles' || k === 'cv:admin') return 'cv';
    if (k === 'cv:adds' || k === 'cv:dns') return 'cv:roles';
    if (k.startsWith('log:')) return SEC.LOGS.windows.includes(k.slice(4)) ? 'wl' : 'as';
    return 'root';
  }
  const nodeName = k => k.startsWith('log:') ? k.slice(4) : CV[k] ? CV[k].name : NAMES[k] || k;
  const nodeIcon = k => k === 'root' ? ICON.root : k === 'cv' ? ICON.cvfolder : k === 'subs' ? ICON.subs : k.startsWith('log:') ? ICON.log : CV[k] ? ICON.cview : ICON.folder;
  const isEvNode = k => k.startsWith('log:') || !!CV[k];
  const nodePath = k => { const p = []; for (let x = k; x && x !== 'root'; x = parentOf(x)) p.unshift(nodeName(x)); return p.join('\\'); };
  const logType = l => ['Setup', 'Forwarded Events'].includes(l) ? 'Operational' : 'Administrative';
  const LOGMAX = { Application: 20480, Security: 131072, System: 20480, Setup: 1028, 'Forwarded Events': 20480, 'Windows PowerShell': 15360 };
  const logMaxKB = l => LOGMAX[l] || 1028;
  function logBytes(l, n) { if (l === 'Forwarded Events' && !n) return 0; const per = l === 'Security' ? 1180 : 640; return Math.min(logMaxKB(l) * 1024, 69632 + Math.ceil(n * per / 65536) * 65536); }
  const logFile = l => ({ 'Forwarded Events': 'ForwardedEvents', 'Hardware Events': 'HardwareEvents' })[l] || l;
  const INSTALLED = new Date(2026, 0, 5, 9, 14, 22).getTime();

  // ---------- Event ID text ("1,3,5-99,-76") ----------
  function parseIds(txt) {
    txt = String(txt || '').trim();
    if (!txt || txt === '<All Event IDs>') return { ok: true, fn: null, text: '', inc: [], exc: [] };
    const inc = [], exc = [];
    for (let tok of txt.split(',')) {
      tok = tok.trim(); if (!tok) continue;
      let neg = false; if (tok[0] === '-') { neg = true; tok = tok.slice(1).trim(); }
      const m = tok.match(/^(\d{1,5})\s*(?:-\s*(\d{1,5}))?$/); if (!m) return { ok: false };
      const a = +m[1], b = m[2] !== undefined ? +m[2] : a;
      if (a > 65535 || b > 65535 || b < a) return { ok: false };
      (neg ? exc : inc).push([a, b]);
    }
    const fn = id => (!inc.length || inc.some(([a, b]) => id >= a && id <= b)) && !exc.some(([a, b]) => id >= a && id <= b);
    return { ok: true, fn: inc.length || exc.length ? fn : null, text: txt.replace(/\s+/g, ''), inc, exc };
  }
  const LOGGED = [['any', 'Any time', 0], ['1h', 'Last hour', HOUR], ['12h', 'Last 12 hours', 12 * HOUR], ['24h', 'Last 24 hours', DAY], ['7d', 'Last 7 days', 7 * DAY], ['30d', 'Last 30 days', 30 * DAY]];
  const KEYWORDS = ['Audit Failure', 'Audit Success', 'Classic', 'Correlation Hint', 'Response Time', 'SQM', 'WDI Context', 'WDI Diag'];
  const emptyFilter = () => ({ logged: 'any', levels: [], srcs: [], idText: '', tasks: [], kws: [], users: [], comps: [] });
  function filterFn(f) {
    const L = LOGGED.find(x => x[0] === f.logged), now = Date.now(), ids = parseIds(f.idText);
    return i => {
      if (L && L[2] && now - i.t > L[2]) return false;
      if (f.levels.length && !f.levels.includes(i.level)) return false;
      if (f.srcs.length && !f.srcs.includes(i.source)) return false;
      if (ids.fn && !ids.fn(i.id)) return false;
      if (f.tasks.length && !f.tasks.includes(i.task)) return false;
      if (f.kws.length && !f.kws.includes(i.keywords)) return false;
      if (f.users.length && !f.users.some(u => lc(u) === lc(i.user) || lc(u) === 'mochi\\' + lc(i.user))) return false;
      if (f.comps.length && !f.comps.some(c => lc(c) === lc(i.computer) || lc(c) === lc(i.computer.split('.')[0]))) return false;
      return true;
    };
  }
  function queryXml(logs, f) {
    const conds = [], ids = parseIds(f.idText);
    if (f.srcs.length) conds.push(`Provider[${f.srcs.map(s => `@Name='${s}'`).join(' or ')}]`);
    if (f.levels.length) conds.push(`(${f.levels.map(l => l === 'Information' ? 'Level=4 or Level=0' : 'Level=' + LVLN[l]).join(' or ')})`);
    if (ids.inc.length) conds.push(`(${ids.inc.map(([a, b]) => a === b ? `EventID=${a}` : ` (EventID &gt;= ${a} and EventID &lt;= ${b}) `).join(' or ')})`);
    if (f.tasks.length) conds.push(`(${f.tasks.map(t => `Task = ${TASKN[t] ?? 0}`).join(' or ')})`);
    if (f.kws.length) conds.push(`band(Keywords,${f.kws.reduce((a, k) => a + (k === 'Audit Success' ? 9007199254740992 : k === 'Audit Failure' ? 4503599627370496 : 36028797018963968), 0)})`);
    const L = LOGGED.find(x => x[0] === f.logged); if (L && L[2]) conds.push(`TimeCreated[timediff(@SystemTime) &lt;= ${L[2]}]`);
    if (f.users.length) conds.push(`Security[${f.users.map(u => `@UserID='${u}'`).join(' or ')}]`);
    if (f.comps.length) conds.push(`(${f.comps.map(c => `Computer='${c}'`).join(' or ')})`);
    const sel = conds.length ? `*[System[${conds.join(' and ')}]]` : '*';
    const exc = ids.exc.length ? `*[System[(${ids.exc.map(([a, b]) => a === b ? `EventID=${a}` : ` (EventID &gt;= ${a} and EventID &lt;= ${b}) `).join(' or ')})]]` : '';
    return `<QueryList>\n  <Query Id="0" Path="${logs[0]}">\n${logs.map(l => `    <Select Path="${l}">${sel}</Select>`).join('\n')}${exc ? '\n' + logs.map(l => `    <Suppress Path="${l}">${exc}</Suppress>`).join('\n') : ''}\n  </Query>\n</QueryList>`;
  }

  // ---------- columns ----------
  const COLS_SEC = [['kw', 'Keywords', 110], ['time', 'Date and Time', 150], ['src', 'Source', 200], ['id', 'Event ID', 64], ['task', 'Task Category', 170]];
  const COLS_STD = [['level', 'Level', 100], ['time', 'Date and Time', 150], ['src', 'Source', 170], ['id', 'Event ID', 64], ['task', 'Task Category', 140]];
  const COLS_FOLD = [['name', 'Name', 220], ['type', 'Type', 110], ['n', 'Number of Events', 120], ['size', 'Size', 90]];
  const COLS_CV = [['name', 'Name', 240], ['desc', 'Description', 360]];
  const COLS_SUBS = [['name', 'Name', 160], ['status', 'Status', 90], ['type', 'Type', 90], ['src', 'Source Computers', 130], ['desc', 'Description', 200]];

  function mount(root, host) {
    const W = () => host.world();
    const S = {
      at: 'root', open: new Set(['root', 'wl']), back: [], fwd: [], pane: 'tree', tree: true, act: true, pv: true, treeW: 230, actW: 220, pvH: 0,
      sort: { col: 'time', dir: -1, user: false }, colw: { sec: COLS_SEC.map(c => c[2]), std: COLS_STD.map(c => c[2]), fold: COLS_FOLD.map(c => c[2]), cv: COLS_CV.map(c => c[2]), subs: COLS_SUBS.map(c => c[2]) },
      selR: null, filters: {}, pvTab: 'General', dv: { xml: false, sys: false, data: true }, asec: {}, recent: [], ov: { overview: true, summary: true, recent: true, logsum: true }, ovGrp: new Set(), cur: [], narrow: false, refreshed: Date.now(),
    };
    root.innerHTML = `<div class="mmc evv" tabindex="-1">
      <div class="mmc-menubar" role="menubar">${[['file', 'File'], ['action', 'Action'], ['view', 'View'], ['help', 'Help']].map(([k, l]) => `<button class="mb" data-mb="${k}" role="menuitem">${l}</button>`).join('')}</div>
      <div class="mmc-tools" role="toolbar">${[['back', 'Back'], ['fwd', 'Forward'], '|', ['up', 'Up one level'], ['tree', 'Show/Hide Console Tree'], '|', ['props', 'Properties'], ['help', 'Help'], '|', ['act', 'Show/Hide Action Pane']]
        .map(t => t === '|' ? '<span class="tsep"></span>' : `<button class="tbtn" data-t="${t[0]}" title="${esc(t[1])}" aria-label="${esc(t[1])}">${TI[t[0]]}</button>`).join('')}</div>
      <div class="mmc-main">
        <div class="mmc-tree" tabindex="0" role="tree" aria-label="Console tree"></div>
        <div class="mmc-split" data-sp="tree" aria-hidden="true"></div>
        <div class="mmc-res evv-mid"></div>
        <div class="mmc-split evv-asp" data-sp="act" aria-hidden="true"></div>
        <div class="evv-act" role="region" aria-label="Actions"></div>
      </div>
      <div class="mmc-status"><span></span></div>
    </div>`;
    const $ = s => root.querySelector(s);
    const mmc = $('.mmc'), treeEl = $('.mmc-tree'), mid = $('.evv-mid'), actEl = $('.evv-act'), statusEl = $('.mmc-status span');
    const menus = document.createElement('div'); menus.className = 'xmenus evv-menus';
    (host.layer || document.body).appendChild(menus);
    const INFO = new WeakMap();
    const info = e => { let i = INFO.get(e); if (!i) { i = SEC.evInfo(e); INFO.set(e, i); } return i; };

    // ---------- data ----------
    const nodeLogs = k => k.startsWith('log:') ? [k.slice(4)] : CV[k] ? (CV[k].logs || allLogs()) : [];
    function rawEvents(k) {
      const w = W(); if (!w || !w.events) return [];
      let out = [];
      for (const l of nodeLogs(k)) for (const e of SEC.eventsOf(w, l)) out.push({ e, i: info(e) });
      if (CV[k] && CV[k].levels) out = out.filter(x => CV[k].levels.includes(x.i.level));
      return out;
    }
    const SORTERS = {
      kw: x => x.i.keywords, level: x => LVL_ORDER.indexOf(x.i.level), time: x => x.e.t, src: x => srcName(x.i.source), id: x => x.i.id, task: x => x.i.task,
    };
    function eventsFor(k) {
      let list = rawEvents(k);
      const f = S.filters[k]; if (f) { const fn = filterFn(f); list = list.filter(x => fn(x.i)); }
      const s = S.sort, key = SORTERS[s.col] || SORTERS.time;
      list.sort((a, b) => {
        const va = key(a), vb = key(b);
        const c = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), undefined, { sensitivity: 'base' });
        return s.dir * c || (b.e.t - a.e.t) || (b.e.r - a.e.r);
      });
      return list;
    }
    const selected = () => S.selR == null ? null : S.cur.find(x => x.e.r === S.selR) || null;
    function readLog(k) { if (k && k.startsWith('log:')) SEC.read(W(), 'evt:' + k.slice(4), 'gui'); }
    function touchRecent(k) {
      if (k === 'root' || !isEvNode(k)) return;
      const r = S.recent.find(x => x.k === k), now = Date.now();
      if (r) r.mod = now; else S.recent.unshift({ k, created: now, mod: now });
      S.recent.sort((a, b) => b.mod - a.mod); S.recent = S.recent.slice(0, 8);
    }

    // ---------- tree ----------
    function treeHTML() {
      let h = '';
      const walk = (k, d) => {
        const ks = kidsOf(k), op = S.open.has(k), cur = k === S.at;
        h += `<div class="tn${cur ? ' sel' : ''}" role="treeitem" aria-selected="${cur}"${ks.length ? ` aria-expanded="${op}"` : ''} data-k="${enc(k)}" style="--d:${d}"><span class="tw" data-tw="1">${ks.length ? (op ? CHEV_D : CHEV_R) : ''}</span><i class="ic">${nodeIcon(k)}</i><span class="tl">${esc(nodeName(k))}</span></div>`;
        if (op) ks.forEach(x => walk(x, d + 1));
      };
      walk('root', 0);
      return h;
    }

    // ---------- middle pane ----------
    function headHTML(cols, widths, sortable) {
      return `<thead><tr>${cols.map((c, i) => `<th data-col="${c[0]}" style="width:${widths[i]}px"><span class="th">${c[1]}</span>${sortable && S.sort.user && S.sort.col === c[0] ? `<i class="sa">${S.sort.dir > 0 ? UP : DOWN}</i>` : ''}<span class="rz" data-rz="${i}"></span></th>`).join('')}<th class="fill"></th></tr></thead>`;
    }
    const tableHTML = (cols, widths, rows, empty, sortable) => `<table style="min-width:${widths.reduce((a, b) => a + b, 0) + 20}px">${headHTML(cols, widths, sortable)}<tbody>${rows}</tbody></table>${rows ? '' : `<p class="empty">${empty}</p>`}`;
    const isSecView = k => k === 'log:Security';
    function cellHTML(c, x) {
      const i = x.i;
      switch (c) {
        case 'kw': return `<span class="nm"><i class="ic">${i.keywords === 'Audit Failure' ? ICON.lock : ICON.key}</i><span>${esc(i.keywords)}</span></span>`;
        case 'level': return `<span class="nm"><i class="ic">${ICON[i.level] || ICON.Information}</i><span>${esc(i.level)}</span></span>`;
        case 'time': return fmtDT(i.t);
        case 'src': return esc(srcName(i.source));
        case 'id': return String(i.id);
        case 'task': return esc(i.task);
      }
      return '';
    }
    function evTableHTML() {
      const sec = isSecView(S.at), cols = sec ? COLS_SEC : COLS_STD, wd = S.colw[sec ? 'sec' : 'std'];
      const rows = S.cur.map(x => `<tr data-r="${x.e.r}" class="${S.selR === x.e.r ? 'sel fk' : ''}">${cols.map(c => `<td>${cellHTML(c[0], x)}</td>`).join('')}<td class="fill"></td></tr>`).join('');
      return tableHTML(cols, wd, rows, 'There are no items to show in this view.', true);
    }
    function filterLine(k) {
      const f = S.filters[k]; if (!f) return '';
      const parts = [CV[k] ? `Custom View: ${CV[k].name}` : `Log: ${k.slice(4)}`];
      if (f.levels.length) parts.push('Levels: ' + f.levels.join(','));
      parts.push('Source: ' + f.srcs.map(srcName).join(','));
      if (f.idText) parts.push('Event ID: ' + f.idText);
      if (f.tasks.length) parts.push('Task Category: ' + f.tasks.join(','));
      if (f.kws.length) parts.push('Keywords: ' + f.kws.join(','));
      if (f.users.length) parts.push('User: ' + f.users.join(','));
      if (f.comps.length) parts.push('Computer: ' + f.comps.join(','));
      if (f.logged !== 'any') parts.push('Date Range: ' + LOGGED.find(x => x[0] === f.logged)[1]);
      return `Filtered: ${parts.join('; ')}. Number of events: ${num(S.cur.length)}`;
    }
    function evTitle(i) { return `Event ${i.id}, ${srcName(i.source)}`; }
    function msgHTML(s) { // "\tLabel:\t\tValue" lines lined up the way Event Viewer shows them
      return String(s ?? '').split(/\r?\n/).map(line => {
        const m = /^(\t*)([^\t]*)\t+(.*)$/.exec(line) || /^(\t+)()(.*)$/.exec(line);
        if (!m) return esc(line);
        return `${m[1] ? `<span class="evv-in" style="--n:${m[1].length}"></span>` : ''}${m[2] ? `<span class="evv-lab">${esc(m[2])}</span>` : ''}${esc(m[3])}`;
      }).join('\n');
    }
    function generalHTML(i) {
      return `<div class="evv-gen"><div class="evv-msg" tabindex="0">${msgHTML(i.message)}</div>
        <div class="evv-fg">
          <span>Log Name:</span><span class="v s3">${esc(i.log)}</span>
          <span>Source:</span><span class="v">${esc(srcName(i.source))}</span><span>Logged:</span><span class="v">${fmtDT(i.t)}</span>
          <span>Event ID:</span><span class="v">${i.id}</span><span>Task Category:</span><span class="v">${esc(i.task)}</span>
          <span>Level:</span><span class="v">${esc(i.level)}</span><span>Keywords:</span><span class="v">${esc(i.keywords)}</span>
          <span>User:</span><span class="v">${esc(i.user)}</span><span>Computer:</span><span class="v">${esc(i.computer)}</span>
          <span>OpCode:</span><span class="v s3">${esc(i.opcode)}</span>
          <span>More Information:</span><span class="v s3"><a class="evv-link" data-a="olhelp" tabindex="0">Event Log Online Help</a></span>
        </div></div>`;
    }
    function friendlyHTML(x, st) {
      const tree = xmlTree(W(), x.e, x.i), sys = tree.kids[0], body = tree.kids[1];
      const tg = (k, open) => `<span class="evv-tg" data-fv="${k}" role="button" tabindex="0">${open ? '-' : '+'}</span>`;
      let h = `<div class="evv-fv"><div class="evv-fvh">${tg('sys', st.sys)}<b>System</b></div>`;
      if (st.sys) {
        h += '<table class="evv-fvt">';
        for (const n of sys.kids) {
          if (n.attrs.length) { h += `<tr><td colspan="2" class="g">- ${esc(n.tag)}</td></tr>` + n.attrs.map(([k, v]) => `<tr><td class="i2">[ ${esc(k)}]</td><td>${esc(v)}</td></tr>`).join(''); if (n.text) h += `<tr><td class="i1"></td><td>${esc(n.text)}</td></tr>`; }
          else h += `<tr><td class="i1">${esc(n.tag)}</td><td>${esc(n.text || '')}</td></tr>`;
        }
        h += '</table>';
      }
      h += `<div class="evv-fvh">${tg('data', st.data)}<b>${esc(body.tag)}</b></div>`;
      if (st.data) {
        h += '<table class="evv-fvt">';
        const rowsOf = (n, cls) => n.kids.map(k => k.kids.length ? `<tr><td colspan="2" class="g ${cls}">- ${esc(k.tag)}</td></tr>` + rowsOf(k, 'i2') : `<tr><td class="${cls}">${esc(k.tag === 'Data' ? (k.attrs[0] ? k.attrs[0][1] : '') : k.tag)}</td><td>${esc(k.text ?? '')}</td></tr>`).join('');
        h += rowsOf(body, 'i1') + '</table>';
      }
      return h + '</div>';
    }
    function detailsHTML(x, st, nm) {
      return `<div class="evv-det"><div class="evv-dvr"><label class="xc evv-rb"><input type="radio" name="${nm}" data-dv="f"${st.xml ? '' : ' checked'}><span>Friendly View</span></label><label class="xc evv-rb"><input type="radio" name="${nm}" data-dv="x"${st.xml ? ' checked' : ''}><span>XML View</span></label></div>
        <div class="evv-dbox" tabindex="0">${st.xml ? `<div class="evv-xml">${xmlHTML(xmlTree(W(), x.e, x.i))}</div>` : friendlyHTML(x, st)}</div></div>`;
    }
    function previewHTML() {
      const x = selected();
      if (!x) return '<div class="evv-pvh"><span class="evv-pvt"></span><button class="evv-pvx" data-a="pvclose" title="Close" aria-label="Close preview pane">' + XSVG + '</button></div><div class="evv-pvb evv-pvempty"></div>';
      return `<div class="evv-pvh"><span class="evv-pvt">${esc(evTitle(x.i))}</span><button class="evv-pvx" data-a="pvclose" title="Close" aria-label="Close preview pane">${XSVG}</button></div>
        <div class="evv-tabs" role="tablist">${['General', 'Details'].map(t => `<button class="evv-tab${S.pvTab === t ? ' on' : ''}" data-ptab="${t}" role="tab" aria-selected="${S.pvTab === t}">${t}</button>`).join('')}</div>
        <div class="evv-pvb">${S.pvTab === 'General' ? generalHTML(x.i) : detailsHTML(x, S.dv, 'evvdv')}</div>`;
    }
    function folderRows(k) {
      const w = W();
      if (k === 'cv' || k === 'cv:roles') return { cols: COLS_CV, wd: S.colw.cv, rows: kidsOf(k).map(c => `<tr data-k="${enc(c)}"><td><span class="nm"><i class="ic">${nodeIcon(c)}</i><span>${esc(nodeName(c))}</span></span></td><td>${esc(CV[c] ? CV[c].desc : '')}</td><td class="fill"></td></tr>`).join('') };
      if (k === 'subs') return { cols: COLS_SUBS, wd: S.colw.subs, rows: '' };
      return { cols: COLS_FOLD, wd: S.colw.fold, rows: kidsOf(k).map(c => { const l = c.slice(4), n = SEC.eventsOf(w, l).length; return `<tr data-k="${enc(c)}"><td><span class="nm"><i class="ic">${ICON.log}</i><span>${esc(l)}</span></span></td><td>${logType(l)}</td><td>${num(n)}</td><td>${fmtSize(logBytes(l, n))}</td><td class="fill"></td></tr>`; }).join('') };
    }
    function overviewHTML() {
      const w = W(), now = Date.now();
      const types = ['Critical', 'Error', 'Warning', 'Information', 'Audit Success', 'Audit Failure'];
      const G = {}; types.forEach(t => { G[t] = { h: 0, d: 0, wk: 0, rows: {} }; });
      const logRows = [];
      for (const l of allLogs()) {
        const evs = SEC.eventsOf(w, l);
        logRows.push({ l, n: evs.length, mod: evs.length ? Math.max(...evs.map(e => e.t)) : INSTALLED });
        for (const e of evs) {
          const age = now - e.t; if (age > 7 * DAY) continue;
          const i = info(e), ty = i.keywords === 'Audit Success' ? 'Audit Success' : i.keywords === 'Audit Failure' ? 'Audit Failure' : (G[i.level] ? i.level : 'Information');
          const key = i.id + '|' + i.source + '|' + i.log, g = G[ty];
          const r = g.rows[key] || (g.rows[key] = { id: i.id, src: i.source, log: i.log, h: 0, d: 0, wk: 0 });
          for (const o of [g, r]) { o.wk++; if (age <= DAY) o.d++; if (age <= HOUR) o.h++; }
        }
      }
      const sec = (k, title, body) => `<div class="evv-sec"><button class="evv-sech" data-ov="${k}" aria-expanded="${S.ov[k]}"><span>${title}</span><i class="evv-secc${S.ov[k] ? '' : ' shut'}">${UP}</i></button>${S.ov[k] ? `<div class="evv-secb">${body}</div>` : ''}</div>`;
      const sumRows = types.map(t => {
        const g = G[t], op = S.ovGrp.has(t), rows = Object.values(g.rows).sort((a, b) => b.wk - a.wk || a.id - b.id);
        return `<tr class="grp" data-grp="${esc(t)}"><td><span class="nm"><span class="evv-pm">${rows.length ? (op ? '-' : '+') : ''}</span><span>${t}</span></span></td><td>-</td><td>-</td><td>-</td><td>${g.h}</td><td>${g.d}</td><td>${g.wk}</td><td class="fill"></td></tr>` +
          (op ? rows.map(r => `<tr data-sum="${enc(r.log)}|${r.id}"><td></td><td>${r.id}</td><td>${esc(r.src)}</td><td>${esc(r.log)}</td><td>${r.h}</td><td>${r.d}</td><td>${r.wk}</td><td class="fill"></td></tr>`).join('') : '');
      }).join('');
      const recRows = S.recent.map(r => `<tr data-k="${enc(r.k)}"><td>${esc(nodePath(r.k))}</td><td>N/A</td><td>${fmtDT(r.mod)}</td><td>${fmtDT(r.created)}</td><td class="fill"></td></tr>`).join('');
      const lsRows = logRows.map(r => `<tr data-k="${enc('log:' + r.l)}"><td>${esc(r.l)}</td><td>${fmtSize(logBytes(r.l, r.n))}/${(logMaxKB(r.l) / 1024).toFixed(2)} MB</td><td>${fmtDT(r.mod)}</td><td>Enabled</td><td>Overwrite events as necessary</td><td class="fill"></td></tr>`).join('');
      const tbl = (cols, rows, empty) => `<div class="evv-tw"><table class="evv-tbl"><thead><tr>${cols.map(([c, wd]) => `<th style="width:${wd}px">${c}</th>`).join('')}<th class="fill"></th></tr></thead><tbody>${rows}</tbody></table>${rows ? '' : `<p class="empty">${empty}</p>`}</div>`;
      return `<div class="evv-ov" tabindex="0">
        <div class="evv-ovh"><span class="evv-ovt">Overview and Summary</span><span class="evv-ovr">Last refreshed: ${fmtDT(S.refreshed)}</span></div>
        ${sec('overview', 'Overview', '<div class="evv-ovp"><i class="ic">' + ICON.root + '</i><p>To view events that have occurred on your computer, select the appropriate source, log or custom view node in the console tree. The Administrative Events custom view contains all the administrative events, regardless of source. An aggregate view of all the logs is shown below.</p></div>')}
        ${sec('summary', 'Summary of Administrative Events', tbl([['Event Type', 150], ['Event ID', 70], ['Source', 220], ['Log', 120], ['Last hour', 70], ['24 hours', 70], ['7 days', 70]], sumRows, ''))}
        ${sec('recent', 'Recently Viewed Nodes', tbl([['Name', 220], ['Description', 120], ['Modified', 150], ['Created', 150]], recRows, 'There are no items to show in this view.'))}
        ${sec('logsum', 'Log Summary', tbl([['Log Name', 200], ['Size (Current/Maximum)', 150], ['Modified', 150], ['Enabled', 70], ['Retention Policy', 200]], lsRows, ''))}
      </div>`;
    }
    function renderMid() {
      const k = S.at, kind = k === 'root' ? 'ov' : isEvNode(k) ? 'ev' : 'fold';
      if (mid.dataset.kind !== kind) {
        mid.dataset.kind = kind;
        if (kind === 'ev') mid.innerHTML = '<div class="evv-hd"></div><div class="evv-flt" hidden></div><div class="mmc-lv evv-lv" tabindex="0" role="grid" aria-label="Events"></div><div class="evv-hsp" aria-hidden="true"></div><div class="evv-pv"></div>';
        else if (kind === 'fold') mid.innerHTML = '<div class="evv-hd"></div><div class="mmc-lv evv-flv" tabindex="0" role="grid"></div>';
        else mid.innerHTML = '<div class="evv-ovw"></div>';
      }
      if (kind === 'ev') {
        const all = rawEvents(k).length;
        S.cur = eventsFor(k);
        if (S.selR != null && !S.cur.some(x => x.e.r === S.selR)) S.selR = null;
        if (S.selR == null && S.cur.length) S.selR = S.cur[0].e.r; // like the real one: the newest event is selected and previewed
        mid.querySelector('.evv-hd').innerHTML = `<i class="ic">${nodeIcon(k)}</i><b>${esc(nodeName(k))}</b><span>Number of events: ${num(all)}</span>`;
        const fl = mid.querySelector('.evv-flt'), ft = filterLine(k);
        fl.hidden = !ft; fl.innerHTML = ft ? `<i class="ic">${AI.filter}</i><span>${esc(ft)}</span>` : '';
        const lv = mid.querySelector('.evv-lv'), st = lv.scrollTop, sl = lv.scrollLeft;
        lv.innerHTML = evTableHTML(); lv.scrollTop = st; lv.scrollLeft = sl;
        renderPreview();
      } else if (kind === 'fold') {
        const f = folderRows(k);
        mid.querySelector('.evv-hd').innerHTML = `<i class="ic">${nodeIcon(k)}</i><b>${esc(nodeName(k))}</b>${k === 'wl' || k === 'as' ? `<span>Number of logs: ${kidsOf(k).length}</span>` : ''}`;
        const lv = mid.querySelector('.evv-flv'), st = lv.scrollTop;
        lv.innerHTML = tableHTML(f.cols, f.wd, f.rows, 'There are no items to show in this view.', false); lv.scrollTop = st;
        S.cur = [];
      } else {
        const ow = mid.querySelector('.evv-ovw'), ov = ow.firstElementChild, st = ov ? ov.scrollTop : 0;
        ow.innerHTML = overviewHTML(); ow.firstElementChild.scrollTop = st;
        S.cur = [];
      }
    }
    function renderPreview() {
      const pv = mid.querySelector('.evv-pv'), sp = mid.querySelector('.evv-hsp'); if (!pv) return;
      pv.hidden = sp.hidden = !S.pv;
      if (!S.pv) return;
      const h = S.pvH || Math.round(mid.clientHeight * 0.46) || 250;
      pv.style.height = clamp(h, 80, Math.max(80, mid.clientHeight - 90)) + 'px';
      const b = pv.querySelector('.evv-pvb'), st = b ? b.scrollTop : 0, db = pv.querySelector('.evv-dbox'), dst = db ? db.scrollTop : 0;
      pv.innerHTML = previewHTML();
      const b2 = pv.querySelector('.evv-pvb'); if (b2) b2.scrollTop = st;
      const db2 = pv.querySelector('.evv-dbox'); if (db2) db2.scrollTop = dst;
    }
    function paintSel() {
      const lv = mid.querySelector('.evv-lv'); if (!lv) return;
      lv.querySelectorAll('tbody tr').forEach(tr => { const on = +tr.dataset.r === S.selR; tr.classList.toggle('sel', on); tr.classList.toggle('fk', on); });
    }
    function selectR(r, scroll) {
      S.selR = r; paintSel(); renderPreview(); renderActions(); tools();
      if (scroll) { const tr = mid.querySelector(`.evv-lv tbody tr[data-r="${r}"]`); if (tr) tr.scrollIntoView({ block: 'nearest' }); }
      PROPS.forEach(f => f());
    }

    // ---------- Actions pane ----------
    const SEP = { sep: true };
    const viewItems = () => [{ label: 'Add/Remove Columns...', dis: true }, { label: 'Sort By', dis: !isEvNode(S.at), sub: (isSecView(S.at) ? COLS_SEC : COLS_STD).map(c => ({ id: 'sort:' + c[0], label: c[1], check: S.sort.col === c[0] })) },
      { label: 'Group By', dis: true }, SEP, { id: 'pvtoggle', label: 'Preview Pane', check: S.pv, dis: !isEvNode(S.at) }, SEP, { label: 'Customize...', dis: true }];
    const helpItems = () => [{ id: 'help', label: 'Help Topics' }, { id: 'olhelp', label: 'Event Log Online Help' }];
    function nodeActions(k) {
      const top = [{ id: 'opensaved', label: 'Open Saved Log...', icon: 'open', dis: true }, { id: 'createview', label: 'Create Custom View...', icon: 'cview', dis: true }, { id: 'importview', label: 'Import Custom View...', icon: 'import', dis: true }];
      const tail = [SEP, { label: 'View', icon: 'view', sub: viewItems() }, SEP, { id: 'refresh', label: 'Refresh', icon: 'refresh' }, SEP, { label: 'Help', icon: 'help', sub: helpItems() }];
      if (k === 'root') return top.concat([SEP, { id: 'connect', label: 'Connect to Another Computer...', icon: 'connect', dis: true }], tail);
      if (k.startsWith('log:')) {
        const f = !!S.filters[k];
        return top.concat([SEP, { id: 'clear', label: 'Clear Log...', icon: 'clear' }, { id: 'filter', label: 'Filter Current Log...', icon: 'filter' }].concat(f ? [{ id: 'clearfilter', label: 'Clear Filter', icon: 'clearfilter' }] : []),
          [SEP, { id: 'logprops', label: 'Properties', icon: 'props' }, { id: 'find', label: 'Find...', icon: 'find' }, { id: 'saveall', label: f ? 'Save Filtered Log File As...' : 'Save All Events As...', icon: 'save', dis: true },
            { id: 'attachlog', label: 'Attach a Task To this Log...', icon: 'task', dis: true }], tail);
      }
      if (CV[k]) {
        const f = !!S.filters[k];
        return top.concat([SEP, { id: 'filter', label: 'Filter Current Custom View...', icon: 'filter' }].concat(f ? [{ id: 'clearfilter', label: 'Clear Filter', icon: 'clearfilter' }] : []),
          [{ id: 'cvprops', label: 'Properties', icon: 'props', dis: true }, { id: 'find', label: 'Find...', icon: 'find' }, { id: 'cvdel', label: 'Delete', icon: 'del', dis: true }, { id: 'cvcopy', label: 'Copy Custom View...', icon: 'copy', dis: true },
            { id: 'cvexport', label: 'Export Custom View...', icon: 'save', dis: true }, SEP, { id: 'saveall', label: 'Save All Events in Custom View As...', icon: 'save', dis: true }, { id: 'attachcv', label: 'Attach Task To This Custom View...', icon: 'task', dis: true }], tail);
      }
      if (k === 'subs') return top.concat([SEP, { id: 'newsub', label: 'Create Subscription...', icon: 'subs', dis: true }], tail);
      return top.concat(tail);
    }
    function eventActions() {
      return [{ id: 'evprops', label: 'Event Properties', icon: 'evprops' }, { id: 'attachev', label: 'Attach Task To This Event...', icon: 'task', dis: true }, SEP,
        { label: 'Copy', icon: 'copy', sub: [{ id: 'copytext', label: 'Copy Details as Text' }, { id: 'copyxml', label: 'Copy Details as XML' }] }, { id: 'savesel', label: 'Save Selected Events...', icon: 'save', dis: true }, SEP,
        { id: 'refresh', label: 'Refresh', icon: 'refresh' }, SEP, { label: 'Help', icon: 'help', sub: helpItems() }];
    }
    function renderActions() {
      const st = actEl.scrollTop, x = isEvNode(S.at) ? selected() : null;
      const secs = [{ key: 'node', title: nodeName(S.at), items: nodeActions(S.at) }];
      if (x) secs.push({ key: 'ev', title: evTitle(x.i), items: eventActions() });
      actEl.innerHTML = `<div class="evv-ah">Actions</div>` + secs.map(s => {
        const shut = S.asec[s.key];
        return `<div class="evv-as"><button class="evv-ash" data-asec="${s.key}" aria-expanded="${!shut}" title="${esc(s.title)}"><span>${esc(s.title)}</span><i class="evv-secc${shut ? ' shut' : ''}">${UP}</i></button>${shut ? '' : `<div class="evv-asb">${s.items.filter(it => !it.sep).map(it =>
          `<button class="evv-ai" data-ai="${esc(it.id || '')}" data-sec="${s.key}" data-lbl="${esc(it.label)}"${it.dis ? ' disabled' : ''}><i class="ic">${AI[it.icon] || ''}</i><span>${esc(it.label)}</span>${it.sub ? `<i class="evv-aar">${CHEV_R}</i>` : ''}</button>`).join('')}</div>`}</div>`;
      }).join('');
      actEl.scrollTop = st;
      actEl._secs = secs;
    }

    // ---------- toolbar ----------
    function tools() {
      const st = { back: S.back.length > 0, fwd: S.fwd.length > 0, up: S.at !== 'root', tree: true, props: S.at.startsWith('log:'), help: true, act: true };
      root.querySelectorAll('.mmc-tools [data-t]').forEach(b => { b.disabled = !st[b.dataset.t]; });
    }
    function layout() {
      const m = $('.mmc-main');
      m.classList.toggle('notree', !S.tree);
      const showAct = S.act && !S.narrow;
      actEl.hidden = !showAct; $('.evv-asp').hidden = !showAct;
      treeEl.style.width = S.treeW + 'px'; actEl.style.width = S.actW + 'px';
    }
    function render() {
      if (!W()) return;
      const ts = treeEl.scrollTop;
      treeEl.innerHTML = treeHTML(); treeEl.scrollTop = ts;
      layout(); renderMid(); renderActions(); tools();
      statusEl.textContent = '';
      PROPS.forEach(f => f());
    }
    function go(k, opt) {
      opt = opt || {};
      if (k !== S.at && opt.hist !== false) { S.back.push(S.at); if (S.back.length > 50) S.back.shift(); S.fwd = []; }
      if (k !== S.at) { S.selR = null; const lv = mid.querySelector('.mmc-lv'); if (lv) lv.scrollTop = 0; }
      S.at = k;
      for (let p = parentOf(k); p; p = parentOf(p)) S.open.add(p);
      if (k === 'root') S.refreshed = Date.now();
      touchRecent(k); readLog(k); render();
      const lv = mid.querySelector('.mmc-lv'); if (lv && opt.top !== false) lv.scrollTop = 0;
    }
    function refresh() { S.refreshed = Date.now(); readLog(S.at); render(); }
    function changed() { if (host.changed) host.changed(); render(); }

    // ---------- menus (real Win32 menus, like the ones in AD Users and Computers) ----------
    let MS = null;
    function closeMenus() { menus.innerHTML = ''; MS = null; root.querySelectorAll('.mb.on, .tn.ctx').forEach(b => b.classList.remove('on', 'ctx')); }
    function bounds() { const r = (host.layer || document.documentElement).getBoundingClientRect(); return r.width ? r : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }; }
    function menuPanel(list, x, y, level) {
      const el = document.createElement('div');
      el.className = 'xm'; el.setAttribute('role', 'menu'); el.tabIndex = -1;
      el.innerHTML = list.map((it, i) => it.sep ? '<div class="xms" role="separator"></div>' : `<button class="xmi" role="menuitem" data-i="${i}"${it.dis ? ' disabled aria-disabled="true"' : ''}><span class="xck">${it.check ? '&#9679;' : ''}</span><span class="xml">${esc(it.label)}</span><span class="xma">${it.sub ? CHEV_R : ''}</span></button>`).join('');
      el._list = list; el._level = level;
      menus.appendChild(el);
      const B = bounds();
      el.style.left = clamp(x, B.left + 2, B.right - el.offsetWidth - 2) + 'px';
      el.style.top = clamp(y, B.top + 2, B.bottom - el.offsetHeight - 2) + 'px';
      return el;
    }
    function openMenu(list, x, y, tg, bar) {
      closeMenus();
      MS = { levels: [], bar: bar || null, tg: tg || {} };
      const p = menuPanel(list, x, y, 0); MS.levels.push(p);
      if (bar) { const b = root.querySelector(`.mb[data-mb="${bar}"]`); if (b) b.classList.add('on'); }
      p.focus();
    }
    function closeLevels(n) { while (MS && MS.levels.length > n) MS.levels.pop().remove(); }
    function openSub(btn) {
      const panel = btn.closest('.xm'), lvl = panel._level, it = panel._list[+btn.dataset.i];
      closeLevels(lvl + 1);
      if (!it || !it.sub || btn.disabled) return null;
      const b = btn.getBoundingClientRect(), B = bounds();
      const p = menuPanel(it.sub, b.right - 3, b.top - 4, lvl + 1);
      if (b.right + p.offsetWidth > B.right) p.style.left = Math.max(B.left + 2, b.left - p.offsetWidth + 3) + 'px';
      p._from = btn; MS.levels.push(p);
      return p;
    }
    function pickMenu(btn) {
      const it = btn.closest('.xm')._list[+btn.dataset.i];
      if (!it || btn.disabled) return;
      if (it.sub) { const p = openSub(btn); if (p) { const f = p.querySelector('.xmi:not([disabled])'); if (f) f.focus(); } return; }
      const tg = MS && MS.tg; closeMenus();
      if (it.id) run(it.id, tg);
    }
    function barItems(key) {
      if (key === 'file') return [{ label: 'Open...', dis: true }, { label: 'Save', dis: true }, { label: 'Save As...', dis: true }, SEP, { label: 'Add/Remove Snap-in...', dis: true }, { label: 'Options...', dis: true }, SEP, { label: '1 eventvwr', dis: true }, SEP, { id: 'exit', label: 'Exit' }];
      if (key === 'action') { const t = targets(); return t.ev ? eventActions() : nodeActions(t.node); }
      if (key === 'view') return [{ id: 'customize', label: 'Customize...', dis: true }].concat([SEP], viewItems().filter(it => it.label !== 'Customize...'));
      return [{ id: 'help', label: 'Help Topics' }, { label: 'TechCenter Web Site', dis: true }, SEP, { id: 'about', label: 'About Microsoft Management Console...' }, { id: 'about', label: 'About Event Viewer...' }];
    }
    function openBar(key) { const br = root.querySelector(`.mb[data-mb="${key}"]`).getBoundingClientRect(); openMenu(barItems(key), br.left, br.bottom, targets(), key); }
    menus.addEventListener('mouseover', e => {
      const b = e.target.closest('.xmi'); if (!b || !MS) return;
      b.focus();
      const panel = b.closest('.xm'), it = panel._list[+b.dataset.i];
      if (it && it.sub && !b.disabled) { if (!MS.levels[panel._level + 1] || MS.levels[panel._level + 1]._from !== b) openSub(b); }
      else closeLevels(panel._level + 1);
    });
    menus.addEventListener('click', e => { const b = e.target.closest('.xmi'); if (b) pickMenu(b); });
    menus.addEventListener('contextmenu', e => e.preventDefault());
    menus.addEventListener('keydown', e => {
      if (!MS) return;
      const panel = e.target.closest('.xm') || MS.levels[MS.levels.length - 1];
      const btns = [...panel.querySelectorAll('.xmi:not([disabled])')], i = btns.indexOf(document.activeElement), k = e.key;
      const keys = ['file', 'action', 'view', 'help'];
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); const n = btns[(i + (k === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length] || btns[0]; if (n) n.focus(); }
      else if (k === 'ArrowRight') { e.preventDefault(); const b = btns[i]; const it = b && panel._list[+b.dataset.i]; if (it && it.sub) pickMenu(b); else if (MS.bar) openBar(keys[(keys.indexOf(MS.bar) + 1) % 4]); }
      else if (k === 'ArrowLeft') { e.preventDefault(); if (panel._level > 0) { const from = panel._from; closeLevels(panel._level); if (from) from.focus(); } else if (MS.bar) openBar(keys[(keys.indexOf(MS.bar) + 3) % 4]); }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); if (panel._level > 0) { const from = panel._from; closeLevels(panel._level); if (from) from.focus(); } else { closeMenus(); focusPane(); } }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (btns[i]) pickMenu(btns[i]); }
      else if (k === 'Tab') e.preventDefault();
    });
    const outside = e => { if (MS && !menus.contains(e.target) && !(e.target.closest && e.target.closest('.mb'))) closeMenus(); };
    document.addEventListener('pointerdown', outside, true);
    function focusPane() { const lv = mid.querySelector('.mmc-lv'); ((S.pane === 'list' && lv) ? lv : treeEl).focus({ preventScroll: true }); }

    // ---------- Win32 dialog boxes ----------
    const DLGS = [];
    const PROPS = new Set(); // refreshers of open Event Properties boxes
    function dialog(o) {
      const el = document.createElement('div');
      el.className = 'xd' + (o.cls ? ' ' + o.cls : '');
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', o.title);
      const btns = o.buttons === undefined ? [['ok', 'OK', { def: true }], ['cancel', 'Cancel']] : o.buttons;
      el.innerHTML = `<div class="xd-t"><span class="xd-tt">${esc(o.title)}</span>${o.help ? '<button class="xd-tb xd-q" data-b="_help" aria-label="Help" title="Help">?</button>' : ''}<button class="xd-tb xd-x" data-b="_x" aria-label="Close" title="Close">${XSVG}</button></div>
        <div class="xd-b">${o.body}</div>${btns && btns.length ? `<div class="xd-f">${btns.map(([k, l, f]) => `<button class="xb${f && f.def ? ' def' : ''}${f && f.left ? ' left' : ''}" data-b="${k}"${f && f.dis ? ' disabled' : ''}>${l}</button>`).join('')}</div>` : ''}`;
      if (o.width) el.style.width = typeof o.width === 'number' ? o.width + 'px' : o.width;
      const d = { el, o, owner: o.owner || null, close: () => closeDlg(d), q: s => el.querySelector(s), qa: s => [...el.querySelectorAll(s)] };
      if (host.popup) host.popup(el); else document.body.appendChild(el);
      position(d);
      if (o.modal !== false) block(d);
      DLGS.push(d);
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-b]'); if (!b || b.disabled) return;
        e.preventDefault();
        const k = b.dataset.b;
        if (k === '_help') { if (host.help) host.help('eventvwr'); return; }
        if (k === '_x') { const c = el.querySelector('.xd-f [data-b=cancel], .xd-f [data-b=close]'); if (c && !c.disabled) c.click(); else closeDlg(d); return; }
        const r = o.onButton ? o.onButton(k, d) : undefined;
        if (r === false) return;
        if (['ok', 'cancel', 'yes', 'no', 'close'].includes(k) || r === true) closeDlg(d);
      });
      el.addEventListener('keydown', e => {
        if (o.onKey && o.onKey(e, d) === false) { e.stopPropagation(); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const c = el.querySelector('.xd-f [data-b=cancel], .xd-f [data-b=close], .xd-f [data-b=no], [data-b=cancel]'); if (c) c.click(); else closeDlg(d); return; }
        if (e.key === 'Enter') {
          const t = e.target;
          if (!(t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.closest('[data-noenter]'))) { const def = el.querySelector('.xb.def:not([disabled])'); if (def) { e.preventDefault(); def.click(); } }
        }
        e.stopPropagation();
      });
      drag(d);
      if (o.onOpen) o.onOpen(d);
      setTimeout(() => { if (d.closed) return; const f = el.querySelector('[autofocus]') || el.querySelector('.xd-b input.xt:not([disabled]):not([readonly]), .xb.def'); if (f) f.focus(); }, 20);
      return d;
    }
    function position(d) {
      const par = d.el.parentElement; if (!par) return;
      const pr = par.getBoundingClientRect(), or = (d.owner ? d.owner.el : mmc).getBoundingClientRect();
      const ww = d.el.offsetWidth, hh = d.el.offsetHeight;
      let x = or.left - pr.left + (or.width - ww) / 2, y = or.top - pr.top + Math.max(10, (or.height - hh) / 2.4);
      if (d.o.modal === false) { const n = DLGS.filter(x2 => x2.o.modal === false && !x2.closed).length; x += n * 22; y += n * 22; }
      d.el.style.left = Math.round(clamp(x, 4, Math.max(4, pr.width - ww - 4))) + 'px';
      d.el.style.top = Math.round(clamp(y, 4, Math.max(4, pr.height - hh - 4))) + 'px';
    }
    function drag(d) {
      const bar = d.el.querySelector('.xd-t');
      bar.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('.xd-tb')) return;
        e.preventDefault(); bar.setPointerCapture(e.pointerId);
        const pr = d.el.parentElement.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = d.el.offsetLeft, oy = d.el.offsetTop;
        const mv = ev => { d.el.style.left = clamp(ox + ev.clientX - sx, -d.el.offsetWidth + 80, pr.width - 60) + 'px'; d.el.style.top = clamp(oy + ev.clientY - sy, 0, pr.height - 28) + 'px'; };
        const up = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
        bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
      });
    }
    function block(d) {
      const tgt = d.owner ? d.owner.el : mmc;
      let sh = [...tgt.children].find(c => c.classList.contains('xshield'));
      if (!sh) {
        sh = document.createElement('div'); sh.className = 'xshield'; sh._by = [];
        sh.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const top = sh._by[sh._by.length - 1]; if (top) flash(top); });
        sh.addEventListener('contextmenu', e => e.preventDefault());
        tgt.appendChild(sh);
      }
      sh._by.push(d); d.shield = sh;
    }
    function flash(d) { d.el.classList.remove('flash'); void d.el.offsetWidth; d.el.classList.add('flash'); const f = d.el.querySelector('.xb.def') || d.el; if (f.focus) f.focus(); }
    function closeDlg(d) {
      if (d.closed) return; d.closed = true;
      DLGS.filter(x => x.owner === d).forEach(closeDlg);
      if (d.shield) { d.shield._by = d.shield._by.filter(x => x !== d); if (!d.shield._by.length) d.shield.remove(); }
      d.el.remove(); DLGS.splice(DLGS.indexOf(d), 1);
      if (d.o.onClose) d.o.onClose(d);
      const next = d.owner && !d.owner.closed ? d.owner.el.querySelector('.xb.def') : null;
      if (next) next.focus(); else if (!d.owner && !DLGS.some(x => x.o.modal !== false)) focusPane();
    }
    function closeAll() { DLGS.slice().reverse().forEach(closeDlg); closeMenus(); }
    function raise(d) { d.el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }
    function msg(text, opt) {
      opt = opt || {};
      const paras = String(text).split('\n').map(p => p.trim() ? `<p>${esc(p)}</p>` : '').join('');
      return dialog({
        title: opt.title || 'Event Viewer', cls: 'xmsg', owner: opt.owner, width: 'auto',
        body: `<div class="xmsg-m">${opt.icon === null ? '' : `<i class="xmsg-i">${MBI[opt.icon || 'info']}</i>`}<div class="xmsg-tx">${paras}</div></div>`,
        buttons: opt.buttons || [['ok', 'OK', { def: true }]], onButton: opt.onButton, onClose: opt.onClose,
      });
    }
    const tabsHTML = names => `<div class="xtabs" data-rows="1"><div class="xtr">${names.map(t => `<button class="xtab" data-tab="${esc(t)}" role="tab">${esc(t)}</button>`).join('')}</div></div>`;
    function wireTabs(d, first, onShow) {
      const strip = d.q('.xtabs'), names = [...strip.querySelectorAll('.xtab')].map(b => b.dataset.tab);
      const show = name => {
        strip.querySelectorAll('.xtab').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        d.el.querySelectorAll('.xpg').forEach(p => { p.hidden = p.dataset.pg !== name; });
        d.tab = name; if (onShow) onShow(name);
      };
      strip.addEventListener('click', e => { const b = e.target.closest('.xtab'); if (b) { show(b.dataset.tab); b.focus(); } });
      strip.addEventListener('keydown', e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const n = names[(names.indexOf(d.tab) + (e.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length];
        show(n); strip.querySelector(`.xtab[data-tab="${CSS.escape(n)}"]`).focus(); e.preventDefault();
      });
      show(first || names[0]); d.showTab = show;
    }

    // ---------- Event Properties ----------
    let propsD = null;
    function byRecord(r) { // the event shown in Event Properties stays put even if you click to another log
      const x = S.cur.find(y => y.e.r === r); if (x) return x;
      const w = W(), e = w && w.events ? w.events.find(y => y.r === r) : null;
      return e ? { e, i: info(e) } : null;
    }
    function openProps(x) {
      x = x || selected(); if (!x) return;
      if (propsD && !propsD.closed) { propsD.r = x.e.r; propsD.refresh(); raise(propsD); return; }
      const st = { tab: 'General', dv: { xml: false, sys: false, data: true } };
      const d = dialog({
        title: 'Event Properties', cls: 'evv-pd', width: 660, modal: false,
        body: `<div class="evv-pdw"><div class="evv-pdl">${tabsHTML(['General', 'Details'])}<div class="xpanel evv-pdp"><div class="xpg" data-pg="General"></div><div class="xpg" data-pg="Details"></div></div></div>
          <div class="evv-pda"><button class="xb evv-arr" data-b="prev" title="Previous event" aria-label="Previous event">${svg('<path d="M3 10.5l5-5 5 5z" fill="currentColor"/>')}</button><button class="xb evv-arr" data-b="next" title="Next event" aria-label="Next event">${svg('<path d="M3 5.5l5 5 5-5z" fill="currentColor"/>')}</button></div></div>`,
        buttons: [['copy', 'Copy', { left: true }], ['close', 'Close', { def: true }]],
        onButton: (k, dd) => {
          const cur = byRecord(dd.r);
          if (k === 'copy') { if (cur) copyToClipboard(detailsText(W(), cur.e, cur.i)); return false; }
          if (k === 'prev' || k === 'next') {
            const idx = S.cur.findIndex(y => y.e.r === dd.r), n = idx + (k === 'next' ? 1 : -1);
            if (idx > -1 && n >= 0 && n < S.cur.length) { dd.r = S.cur[n].e.r; selectR(dd.r, true); }
            return false;
          }
        },
        onClose: () => { PROPS.delete(d.refresh); propsD = null; },
        onKey: (e, dd) => {
          if ((e.key === 'c' || e.key === 'C') && e.ctrlKey && !(window.getSelection && String(getSelection()))) { const cur = byRecord(dd.r); if (cur) copyToClipboard(detailsText(W(), cur.e, cur.i)); e.preventDefault(); return false; }
        },
      });
      d.r = x.e.r;
      d.refresh = () => {
        if (d.closed) return;
        const cur = byRecord(d.r);
        if (!cur) { closeDlg(d); return; }
        d.q('.xd-tt').textContent = 'Event Properties - ' + evTitle(cur.i);
        const pg = d.q('.xpg[data-pg="General"]'), pd = d.q('.xpg[data-pg="Details"]');
        const gs = pg.querySelector('.evv-msg'), gst = gs ? gs.scrollTop : 0, db = pd.querySelector('.evv-dbox'), dst = db ? db.scrollTop : 0;
        pg.innerHTML = generalHTML(cur.i); pd.innerHTML = detailsHTML(cur, st.dv, 'evvpdv');
        const ix = S.cur.indexOf(cur);
        d.q('[data-b=prev]').disabled = ix <= 0; d.q('[data-b=next]').disabled = ix >= S.cur.length - 1;
        const gs2 = pg.querySelector('.evv-msg'); if (gs2 && gst) gs2.scrollTop = gst;
        const db2 = pd.querySelector('.evv-dbox'); if (db2 && dst) db2.scrollTop = dst;
      };
      wireTabs(d, 'General');
      d.el.addEventListener('change', e => { const r = e.target.closest('[data-dv]'); if (r) { st.dv.xml = r.dataset.dv === 'x'; d.refresh(); } });
      d.el.addEventListener('click', e => {
        const t = e.target.closest('.evv-tg'); if (t) { st.dv[t.dataset.fv] = !st.dv[t.dataset.fv]; d.refresh(); return; }
        if (e.target.closest('[data-a=olhelp]')) { if (host.help) host.help('eventvwr'); }
      });
      PROPS.add(d.refresh);
      d.refresh();
      propsD = d;
      position(d);
    }

    // ---------- Clear Log ----------
    function clearLog(log, owner) {
      msg(`Do you want to save "${log}" before clearing it?`, {
        title: 'Event Viewer', icon: null, owner,
        buttons: [['saveclear', 'Save and Clear', { def: true }], ['clear', 'Clear'], ['cancel', 'Cancel']],
        onButton: k => {
          if (k !== 'saveclear' && k !== 'clear') return;
          SEC.clearLog(W(), log, 'gui');
          S.selR = null;
          changed();
          return true;
        },
      });
    }

    // ---------- Filter Current Log ----------
    function filterDlg(k) {
      if (!isEvNode(k)) return;
      const f0 = S.filters[k] || emptyFilter();
      const evs = rawEvents(k);
      const uniq = a => [...new Set(a)].sort((x, y) => String(x).localeCompare(String(y)));
      const OPTS = { src: uniq(evs.map(x => x.i.source)), task: uniq(evs.map(x => x.i.task)), kw: KEYWORDS };
      const val = { src: new Set(f0.srcs), task: new Set(f0.tasks), kw: new Set(f0.kws) };
      const logs = nodeLogs(k);
      const ckd = (id, dis) => `<div class="xt evv-ckd${dis ? ' dis' : ''}" data-ck="${id}" tabindex="${dis ? -1 : 0}" role="combobox" aria-expanded="false"><span class="evv-ckv"></span><i class="evv-cka">${svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.2"/>')}</i></div>`;
      const lv = (id, label, on) => `<label class="xc"><input type="checkbox" data-lv="${id}"${on ? ' checked' : ''}><span>${label}</span></label>`;
      const d = dialog({
        title: CV[k] ? 'Filter Current Custom View' : 'Filter Current Log', cls: 'evv-fd', width: 560,
        body: `${tabsHTML(['Filter', 'XML'])}<div class="xpanel"><div class="xpg" data-pg="Filter">
          <div class="evv-fgr">
            <span class="xl">Logged:</span><select class="xs" id="evf_logged">${LOGGED.map(([v, l]) => `<option value="${v}"${f0.logged === v ? ' selected' : ''}>${l}</option>`).join('')}<option disabled>Custom range...</option></select>
            <span class="xl">Event level:</span><div class="evv-lvls">${lv('Critical', 'Critical', f0.levels.includes('Critical'))}${lv('Warning', 'Warning', f0.levels.includes('Warning'))}${lv('Verbose', 'Verbose', f0.levels.includes('Verbose'))}${lv('Error', 'Error', f0.levels.includes('Error'))}${lv('Information', 'Information', f0.levels.includes('Information'))}</div>
          </div>
          <div class="evv-bylog">
            <label class="xc"><input type="radio" name="evf_by" checked disabled><span>By log</span></label><span class="xl">Event logs:</span><div class="xt evv-ckd dis"><span class="evv-ckv">${esc(logs.join(','))}</span><i class="evv-cka">${svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.2"/>')}</i></div>
            <label class="xc"><input type="radio" name="evf_by" disabled><span>By source</span></label><span class="xl">Event sources:</span>${ckd('src')}
          </div>
          <p class="evv-idhint">Includes/Excludes Event IDs: Enter ID numbers and/or ID ranges separated by commas. To exclude criteria, type a minus sign first. For example 1,3,5-99,-76</p>
          <input class="xt" id="evf_ids" value="${esc(f0.idText || '<All Event IDs>')}" spellcheck="false" autocomplete="off">
          <div class="evv-fgr evv-fgr2">
            <span class="xl">Task category:</span>${ckd('task')}
            <span class="xl">Keywords:</span>${ckd('kw')}
            <span class="xl">User:</span><input class="xt" id="evf_user" value="${esc(f0.users.join(',') || '<All Users>')}" spellcheck="false" autocomplete="off">
            <span class="xl">Computer(s):</span><input class="xt" id="evf_comp" value="${esc(f0.comps.join(',') || '<All Computers>')}" spellcheck="false" autocomplete="off">
          </div>
          <div class="evv-clr"><button class="xb" data-b="clearf">Clear</button></div>
        </div><div class="xpg" data-pg="XML"><textarea class="xt evv-qx" readonly rows="12" spellcheck="false"></textarea><label class="xc"><input type="checkbox" disabled><span>Edit query manually</span></label></div></div>`,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel']],
        onButton: (b, dd) => {
          if (b === 'clearf') { reset(dd); return false; }
          if (b !== 'ok') return;
          const f = read(dd);
          if (!parseIds(f.idText).ok) { msg('The Event ID filter is not valid. Enter ID numbers and/or ID ranges separated by commas. For example 1,3,5-99,-76', { icon: 'err', owner: dd }); return false; }
          S.filters[k] = f; S.selR = null;
          readLog(k); render();
          const l2 = mid.querySelector('.evv-lv'); if (l2) l2.scrollTop = 0;
        },
        onKey: (e, dd) => { if (e.key === 'Escape' && dd.q('.evv-ckp')) { e.preventDefault(); closeCk(dd); return false; } },
      });
      const split = (s, def) => { s = String(s || '').trim(); return !s || s === def ? [] : s.split(',').map(x => x.trim()).filter(Boolean); };
      function read(dd) {
        return { logged: dd.q('#evf_logged').value, levels: LVL_ORDER.filter(l => dd.q(`[data-lv="${l}"]`).checked), srcs: [...val.src], idText: parseIds(dd.q('#evf_ids').value).ok ? parseIds(dd.q('#evf_ids').value).text : dd.q('#evf_ids').value.trim(),
          tasks: [...val.task], kws: [...val.kw], users: split(dd.q('#evf_user').value, '<All Users>'), comps: split(dd.q('#evf_comp').value, '<All Computers>') };
      }
      function paintCk(dd) { dd.qa('.evv-ckd[data-ck]').forEach(b => { b.querySelector('.evv-ckv').textContent = [...val[b.dataset.ck]].map(v => b.dataset.ck === 'src' ? srcName(v) : v).join(','); }); }
      function reset(dd) {
        dd.q('#evf_logged').value = 'any'; dd.qa('[data-lv]').forEach(c => { c.checked = false; });
        Object.values(val).forEach(s => s.clear()); paintCk(dd);
        dd.q('#evf_ids').value = '<All Event IDs>'; dd.q('#evf_user').value = '<All Users>'; dd.q('#evf_comp').value = '<All Computers>';
      }
      function closeCk(dd) { const p = dd.q('.evv-ckp'); if (p) { p.remove(); dd.qa('.evv-ckd').forEach(b => b.setAttribute('aria-expanded', 'false')); } }
      function openCk(dd, box) {
        const id = box.dataset.ck; closeCk(dd);
        const p = document.createElement('div'); p.className = 'evv-ckp'; p.setAttribute('role', 'listbox');
        p.innerHTML = OPTS[id].length ? OPTS[id].map(v => `<label class="xc"><input type="checkbox" data-ckv="${esc(v)}"${val[id].has(v) ? ' checked' : ''}><span>${esc(id === 'src' ? srcName(v) : v)}</span></label>`).join('') : '<p class="evv-cke">(none)</p>';
        dd.el.appendChild(p);
        const r = box.getBoundingClientRect(), pr = dd.el.getBoundingClientRect();
        p.style.left = (r.left - pr.left) + 'px'; p.style.top = (r.bottom - pr.top) + 'px'; p.style.width = r.width + 'px';
        if (p.getBoundingClientRect().bottom > pr.bottom) p.style.top = Math.max(0, r.top - pr.top - p.offsetHeight) + 'px';
        p._id = id; box.setAttribute('aria-expanded', 'true');
        const f = p.querySelector('input'); if (f) f.focus();
      }
      d.el.addEventListener('click', e => {
        const box = e.target.closest('.evv-ckd[data-ck]');
        if (box) { if (d.q('.evv-ckp') && d.q('.evv-ckp')._id === box.dataset.ck) closeCk(d); else openCk(d, box); return; }
        if (!e.target.closest('.evv-ckp')) closeCk(d);
      });
      d.el.addEventListener('keydown', e => { const box = e.target.closest('.evv-ckd[data-ck]'); if (box && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || (e.key === 'F4'))) { e.preventDefault(); e.stopPropagation(); openCk(d, box); } }, true);
      d.el.addEventListener('change', e => {
        const c = e.target.closest('[data-ckv]'); if (!c) return;
        const p = c.closest('.evv-ckp'), s = val[p._id];
        if (c.checked) s.add(c.dataset.ckv); else s.delete(c.dataset.ckv);
        paintCk(d);
      });
      const idBox = d.q('#evf_ids');
      ['#evf_ids', '#evf_user', '#evf_comp'].forEach(s => d.q(s).addEventListener('focus', ev => ev.target.select()));
      wireTabs(d, 'Filter', name => { if (name === 'XML') { closeCk(d); d.q('.evv-qx').value = queryXml(logs, read(d)); } });
      paintCk(d);
      setTimeout(() => { if (!d.closed) { idBox.focus(); idBox.select(); } }, 30);
    }

    // ---------- Find ----------
    let findD = null;
    function findDlg() {
      if (!isEvNode(S.at)) return;
      if (findD && !findD.closed) { raise(findD); findD.q('#evfind').focus(); return; }
      const d = dialog({
        title: 'Find', cls: 'evv-find', width: 400, modal: false, buttons: [],
        body: `<div class="evv-findw"><div class="evv-findl"><label class="xl" for="evfind">Find what:</label><input class="xt" id="evfind" spellcheck="false" autocomplete="off"></div><div class="evv-findb"><button class="xb def" data-b="next">Find Next</button><button class="xb" data-b="cancel">Cancel</button></div></div>`,
        onButton: (k, dd) => {
          if (k !== 'next') return;
          const q = lc(dd.q('#evfind').value.trim()); if (!q) return false;
          const list = S.cur; if (!list.length) { msg('Search string not found.', { owner: dd }); return false; }
          const start = list.findIndex(x => x.e.r === S.selR);
          for (let n = 1; n <= list.length; n++) {
            const x = list[(start + n + list.length) % list.length], i = x.i;
            const hay = [i.message, srcName(i.source), i.source, String(i.id), i.task, i.level, i.keywords, i.computer, i.user, fmtDT(i.t)].concat(Object.values(i.data || {}).map(String));
            if (hay.some(h => lc(h).includes(q))) { selectR(x.e.r, true); return false; }
          }
          msg('Search string not found.', { owner: dd });
          return false;
        },
        onClose: () => { findD = null; },
      });
      findD = d;
    }

    // ---------- Log Properties ----------
    function logProps(log) {
      const w = W(), evs = SEC.eventsOf(w, log), bytes = logBytes(log, evs.length), mod = evs.length ? Math.max(...evs.map(e => e.t)) : INSTALLED;
      const row = (l, v) => `<span class="xl">${l}</span><input class="xt evv-ro" readonly value="${esc(v)}">`;
      const d = dialog({
        title: `Log Properties - ${log} (Type: ${logType(log)})`, cls: 'evv-lp', width: 520, help: true,
        body: `${tabsHTML(['General', 'Subscriptions'])}<div class="xpanel"><div class="xpg" data-pg="General">
          <div class="evv-lpg">${row('Full Name:', logFile(log))}${row('Log path:', `%SystemRoot%\\System32\\Winevt\\Logs\\${logFile(log)}.evtx`)}${row('Log size:', `${fmtSize(bytes)}(${num(bytes)} bytes)`)}
          ${row('Created:', fmtLong(INSTALLED))}${row('Modified:', fmtLong(mod))}${row('Accessed:', fmtLong(Math.max(mod, Date.now() - 60000)))}</div>
          <label class="xc"><input type="checkbox" checked disabled><span>Enable logging</span></label>
          <div class="xrow"><span class="xl">Maximum log size ( KB ):</span><input class="xt" data-w="sm" value="${logMaxKB(log)}" disabled></div>
          <span class="xl">When maximum event log size is reached:</span>
          <div class="ind"><label class="xc"><input type="radio" name="evlp" checked disabled><span>Overwrite events as needed (oldest events first)</span></label><label class="xc"><input type="radio" name="evlp" disabled><span>Archive the log when full, do not overwrite events</span></label><label class="xc"><input type="radio" name="evlp" disabled><span>Do not overwrite events ( Clear logs manually )</span></label></div>
          <div class="evv-clr"><button class="xb" data-b="clearlog">Clear Log</button></div>
        </div><div class="xpg" data-pg="Subscriptions"><p>There are no subscriptions that collect events into this log.</p></div></div>`,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }]],
        onButton: (k, dd) => { if (k === 'clearlog') { clearLog(log, dd); return false; } },
      });
      wireTabs(d, 'General');
    }
    function about() {
      dialog({ title: 'About Event Viewer', width: 420, cls: 'xabout', buttons: [['ok', 'OK', { def: true }]],
        body: `<div class="xmsg-m"><i class="xmsg-i">${APPICON}</i><div class="xmsg-tx"><p><b>Event Viewer</b></p><p>A practice copy of Event Viewer (eventvwr.msc) for Mochi Help Desk. It looks and works like the console on Windows Server 2025, but the logs on DC01 only exist in your browser.</p></div></div>` });
    }

    // ---------- doing things ----------
    function targets() {
      const x = isEvNode(S.at) ? selected() : null;
      return S.pane === 'list' && x ? { node: S.at, ev: x } : { node: S.at };
    }
    function run(id, tg) {
      tg = tg || targets();
      const node = tg.node || S.at;
      const ev = tg.ev || (isEvNode(S.at) ? selected() : null);
      if (id.startsWith('sort:')) { const c = id.slice(5); S.sort = { col: c, dir: S.sort.col === c ? -S.sort.dir : (c === 'time' ? -1 : 1), user: true }; render(); return; }
      switch (id) {
        case 'back': if (S.back.length) { S.fwd.push(S.at); go(S.back.pop(), { hist: false }); } return;
        case 'fwd': if (S.fwd.length) { S.back.push(S.at); go(S.fwd.pop(), { hist: false }); } return;
        case 'up': { const u = parentOf(S.at); if (u) go(u); return; }
        case 'tree': S.tree = !S.tree; layout(); return;
        case 'act': S.act = !S.act; layout(); return;
        case 'props': if (S.at.startsWith('log:')) logProps(S.at.slice(4)); return;
        case 'refresh': refresh(); return;
        case 'help': case 'olhelp': if (host.help) host.help('eventvwr'); return;
        case 'about': about(); return;
        case 'exit': closeAll(); if (host.close) host.close(); return;
        case 'pvtoggle': S.pv = !S.pv; renderMid(); return;
        case 'clear': if (node.startsWith('log:')) clearLog(node.slice(4)); return;
        case 'filter': if (node !== S.at) go(node); filterDlg(node); return;
        case 'clearfilter': delete S.filters[node]; S.selR = null; readLog(node); render(); return;
        case 'logprops': if (node.startsWith('log:')) logProps(node.slice(4)); return;
        case 'find': if (node !== S.at) go(node); findDlg(); return;
        case 'evprops': if (ev) openProps(ev); return;
        case 'copytext': if (ev) copyToClipboard(detailsText(W(), ev.e, ev.i)); return;
        case 'copyxml': if (ev) copyToClipboard(xmlText(xmlTree(W(), ev.e, ev.i))); return;
      }
    }

    // ---------- mouse and keyboard ----------
    function toggle(k) {
      if (S.open.has(k)) { S.open.delete(k); let p = S.at, below = false; while (p) { p = parentOf(p); if (p === k) { below = true; break; } } if (below) { go(k); return; } }
      else S.open.add(k);
      render();
    }
    root.querySelector('.mmc-tools').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b && !b.disabled) run(b.dataset.t, { node: S.at }); });
    const bar = root.querySelector('.mmc-menubar');
    bar.addEventListener('click', e => { const b = e.target.closest('.mb'); if (!b) return; if (MS && MS.bar === b.dataset.mb) closeMenus(); else openBar(b.dataset.mb); });
    bar.addEventListener('mouseover', e => { const b = e.target.closest('.mb'); if (b && MS && MS.bar && MS.bar !== b.dataset.mb) openBar(b.dataset.mb); });

    treeEl.addEventListener('focusin', () => { S.pane = 'tree'; });
    treeEl.addEventListener('click', e => {
      const tn = e.target.closest('.tn'); if (!tn) return;
      const k = dec(tn.dataset.k);
      if (e.target.closest('[data-tw]') && kidsOf(k).length) { toggle(k); return; }
      if (k !== S.at) go(k);
    });
    treeEl.addEventListener('dblclick', e => { const tn = e.target.closest('.tn'); if (!tn || e.target.closest('[data-tw]')) return; const k = dec(tn.dataset.k); if (kidsOf(k).length) toggle(k); });
    treeEl.addEventListener('contextmenu', e => {
      e.preventDefault();
      const tn = e.target.closest('.tn'); if (!tn) return;
      treeEl.focus({ preventScroll: true });
      const k = dec(tn.dataset.k); tn.classList.add('ctx');
      openMenu(nodeActions(k), e.clientX, e.clientY, { node: k });
    });
    treeEl.addEventListener('keydown', e => {
      const nodes = [...treeEl.querySelectorAll('.tn')].map(n => dec(n.dataset.k)), i = nodes.indexOf(S.at), kids = kidsOf(S.at);
      switch (e.key) {
        case 'ArrowDown': e.preventDefault(); if (i < nodes.length - 1) go(nodes[i + 1]); break;
        case 'ArrowUp': e.preventDefault(); if (i > 0) go(nodes[i - 1]); break;
        case 'ArrowRight': e.preventDefault(); if (kids.length) { if (!S.open.has(S.at)) toggle(S.at); else go(kids[0]); } break;
        case 'ArrowLeft': e.preventDefault(); if (kids.length && S.open.has(S.at)) toggle(S.at); else { const u = parentOf(S.at); if (u) go(u); } break;
        case 'Home': e.preventDefault(); go('root'); break;
        case 'End': e.preventDefault(); go(nodes[nodes.length - 1]); break;
        case 'Enter': e.preventDefault(); if (kids.length) toggle(S.at); break;
        case 'F10': if (!e.shiftKey) return; // fall through
        case 'ContextMenu': { e.preventDefault(); const tn = treeEl.querySelector('.tn.sel'); if (!tn) return; const r = tn.getBoundingClientRect(); openMenu(nodeActions(S.at), r.left + 30, r.bottom, { node: S.at }); return; }
        default: return;
      }
      const sel = treeEl.querySelector('.tn.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
    });

    mid.addEventListener('focusin', e => { if (e.target.closest('.evv-lv, .evv-pv')) { S.pane = 'list'; } else if (e.target.closest('.evv-flv')) S.pane = 'list'; });
    mid.addEventListener('click', e => {
      if (e.target.closest('.rz')) return;
      const a = e.target.closest('[data-a]');
      if (a) { if (a.dataset.a === 'pvclose') { S.pv = false; renderMid(); } else if (a.dataset.a === 'olhelp') run('olhelp'); return; }
      const pt = e.target.closest('[data-ptab]'); if (pt) { S.pvTab = pt.dataset.ptab; renderPreview(); return; }
      const tg = e.target.closest('.evv-tg'); if (tg) { S.dv[tg.dataset.fv] = !S.dv[tg.dataset.fv]; renderPreview(); return; }
      const ov = e.target.closest('[data-ov]'); if (ov) { S.ov[ov.dataset.ov] = !S.ov[ov.dataset.ov]; renderMid(); return; }
      const grp = e.target.closest('tr[data-grp]'); if (grp) { const g = grp.dataset.grp; if (S.ovGrp.has(g)) S.ovGrp.delete(g); else S.ovGrp.add(g); renderMid(); return; }
      const th = e.target.closest('.evv-lv th[data-col]');
      if (th) { run('sort:' + th.dataset.col); return; }
      const tr = e.target.closest('.evv-lv tbody tr');
      if (tr) { selectR(+tr.dataset.r); return; }
      const fr = e.target.closest('.evv-flv tbody tr, .evv-ov tbody tr[data-k], .evv-ov tbody tr[data-sum]');
      if (fr) { fr.parentElement.querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel')); fr.classList.add('sel'); }
    });
    mid.addEventListener('dblclick', e => {
      const tr = e.target.closest('.evv-lv tbody tr'); if (tr) { selectR(+tr.dataset.r); openProps(); return; }
      const fr = e.target.closest('.evv-flv tbody tr[data-k], .evv-ov tbody tr[data-k]'); if (fr) { go(dec(fr.dataset.k)); return; }
      const sr = e.target.closest('.evv-ov tbody tr[data-sum]');
      if (sr) { const [l, id] = sr.dataset.sum.split('|'); const k = 'log:' + dec(l); S.filters[k] = Object.assign(emptyFilter(), { idText: id }); go(k); }
    });
    mid.addEventListener('change', e => { const r = e.target.closest('[data-dv]'); if (r) { S.dv.xml = r.dataset.dv === 'x'; renderPreview(); } });
    mid.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (e.target.closest('thead')) return;
      const tr = e.target.closest('.evv-lv tbody tr');
      if (tr) { const lv = mid.querySelector('.evv-lv'); lv.focus({ preventScroll: true }); S.pane = 'list'; selectR(+tr.dataset.r); openMenu(eventActions(), e.clientX, e.clientY, { node: S.at, ev: selected() }); return; }
      if (e.target.closest('.evv-pv')) return;
      const fr = e.target.closest('.evv-flv tbody tr[data-k]');
      if (fr) { openMenu(nodeActions(dec(fr.dataset.k)), e.clientX, e.clientY, { node: dec(fr.dataset.k) }); return; }
      openMenu(nodeActions(S.at), e.clientX, e.clientY, { node: S.at });
    });
    mid.addEventListener('keydown', e => {
      const lv = e.target.closest('.evv-lv');
      if (lv && e.target === lv) {
        const list = S.cur; if (!list.length) return;
        const i = list.findIndex(x => x.e.r === S.selR), rows = Math.max(1, Math.floor(lv.clientHeight / 22) - 2);
        const move = n => { n = clamp(n, 0, list.length - 1); selectR(list[n].e.r, true); };
        switch (e.key) {
          case 'ArrowDown': e.preventDefault(); move(i + 1); return;
          case 'ArrowUp': e.preventDefault(); move(i < 0 ? 0 : i - 1); return;
          case 'PageDown': e.preventDefault(); move(i + rows); return;
          case 'PageUp': e.preventDefault(); move(i - rows); return;
          case 'Home': e.preventDefault(); move(0); return;
          case 'End': e.preventDefault(); move(list.length - 1); return;
          case 'Enter': e.preventDefault(); if (selected()) openProps(); return;
          case 'c': case 'C': if (e.ctrlKey && selected()) { e.preventDefault(); run('copytext'); } return;
          case 'F10': if (!e.shiftKey) return; // fall through
          case 'ContextMenu': {
            e.preventDefault();
            const tr = S.selR != null && lv.querySelector(`tbody tr[data-r="${S.selR}"]`), r = (tr || lv).getBoundingClientRect();
            if (tr) openMenu(eventActions(), r.left + 40, r.bottom, { node: S.at, ev: selected() }); else openMenu(nodeActions(S.at), r.left + 40, r.top + 30, { node: S.at });
            return;
          }
        }
        return;
      }
      const fl = e.target.closest('.evv-flv, .evv-ov');
      if (fl && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter')) {
        const rows = [...fl.querySelectorAll('tbody tr[data-k]')]; if (!rows.length) return;
        const i = rows.findIndex(r => r.classList.contains('sel'));
        e.preventDefault();
        if (e.key === 'Enter') { if (i > -1) go(dec(rows[i].dataset.k)); return; }
        const n = clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, rows.length - 1);
        rows.forEach((r, j) => r.classList.toggle('sel', j === n)); rows[n].scrollIntoView({ block: 'nearest' });
      }
      if (e.target.closest('.evv-tg') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); }
      if (e.target.closest('.evv-link') && e.key === 'Enter') { e.preventDefault(); run('olhelp'); }
    });
    mid.addEventListener('pointerdown', e => {
      const rz = e.target.closest('.rz');
      if (rz) {
        e.preventDefault(); e.stopPropagation();
        const lvEl = rz.closest('.mmc-lv'), kind = lvEl.classList.contains('evv-lv') ? (isSecView(S.at) ? 'sec' : 'std') : (S.at === 'cv' || S.at === 'cv:roles') ? 'cv' : S.at === 'subs' ? 'subs' : 'fold';
        const i = +rz.dataset.rz, th = rz.parentElement, sx = e.clientX, ow = S.colw[kind][i];
        rz.setPointerCapture(e.pointerId);
        const mv = ev => { S.colw[kind][i] = Math.max(36, ow + ev.clientX - sx); th.style.width = S.colw[kind][i] + 'px'; lvEl.querySelector('table').style.minWidth = S.colw[kind].reduce((a, b) => a + b, 0) + 20 + 'px'; };
        const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); rz.removeEventListener('pointercancel', up); };
        rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up); rz.addEventListener('pointercancel', up);
        return;
      }
      const hs = e.target.closest('.evv-hsp');
      if (hs) {
        e.preventDefault(); hs.setPointerCapture(e.pointerId);
        const pv = mid.querySelector('.evv-pv'), sy = e.clientY, oh = pv.offsetHeight;
        const mv = ev => { S.pvH = clamp(oh - (ev.clientY - sy), 80, Math.max(80, mid.clientHeight - 90)); pv.style.height = S.pvH + 'px'; };
        const up = () => { hs.removeEventListener('pointermove', mv); hs.removeEventListener('pointerup', up); hs.removeEventListener('pointercancel', up); };
        hs.addEventListener('pointermove', mv); hs.addEventListener('pointerup', up); hs.addEventListener('pointercancel', up);
      }
    });

    actEl.addEventListener('click', e => {
      const h = e.target.closest('[data-asec]'); if (h) { S.asec[h.dataset.asec] = !S.asec[h.dataset.asec]; renderActions(); return; }
      const b = e.target.closest('.evv-ai'); if (!b || b.disabled) return;
      const sec = (actEl._secs || []).find(s => s.key === b.dataset.sec); if (!sec) return;
      const it = sec.items.find(x => !x.sep && x.label === b.dataset.lbl);
      const tg = b.dataset.sec === 'ev' ? { node: S.at, ev: selected() } : { node: S.at };
      if (it && it.sub) { const r = b.getBoundingClientRect(); openMenu(it.sub, r.left, r.bottom, tg); return; }
      if (it && it.id) run(it.id, tg);
    });

    root.querySelectorAll('.mmc-split').forEach(sp => sp.addEventListener('pointerdown', e => {
      e.preventDefault(); sp.setPointerCapture(e.pointerId);
      const which = sp.dataset.sp, sx = e.clientX, ow = which === 'tree' ? S.treeW : S.actW, max = Math.max(160, mmc.clientWidth - 240);
      const mv = ev => {
        if (which === 'tree') { S.treeW = clamp(ow + ev.clientX - sx, 90, max); treeEl.style.width = S.treeW + 'px'; }
        else { S.actW = clamp(ow - (ev.clientX - sx), 120, max); actEl.style.width = S.actW + 'px'; }
      };
      const up = () => { sp.removeEventListener('pointermove', mv); sp.removeEventListener('pointerup', up); sp.removeEventListener('pointercancel', up); };
      sp.addEventListener('pointermove', mv); sp.addEventListener('pointerup', up); sp.addEventListener('pointercancel', up);
    }));
    mmc.addEventListener('keydown', e => {
      if (e.key === 'F5') { e.preventDefault(); refresh(); }
      else if (e.ctrlKey && (e.key === 'f' || e.key === 'F') && isEvNode(S.at)) { e.preventDefault(); findDlg(); }
      else if (e.altKey && !e.ctrlKey && ['f', 'a', 'v', 'h'].includes(e.key.toLowerCase())) { e.preventDefault(); openBar({ f: 'file', a: 'action', v: 'view', h: 'help' }[e.key.toLowerCase()]); const p = MS && MS.levels[0]; const f = p && p.querySelector('.xmi:not([disabled])'); if (f) f.focus(); }
    });
    addEventListener('resize', closeMenus);
    addEventListener('blur', closeMenus);
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        const nar = mmc.clientWidth < 640;
        if (nar !== S.narrow) { S.narrow = nar; layout(); }
        if (S.treeW > mmc.clientWidth * 0.45) treeEl.style.width = Math.max(90, Math.round(mmc.clientWidth * 0.4)) + 'px'; else treeEl.style.width = S.treeW + 'px';
        const pv = mid.querySelector('.evv-pv'); if (pv && !pv.hidden) { const h = S.pvH || Math.round(mid.clientHeight * 0.46); pv.style.height = clamp(h, 80, Math.max(80, mid.clientHeight - 90)) + 'px'; }
      });
      ro.observe(mmc);
    }

    render();
    return {
      render,
      closeDialogs: closeAll,
      onOpen(arg) {
        if (typeof arg === 'string' && arg) {
          const l = arg.replace(/^log:/, '');
          const m = allLogs().find(x => lc(x) === lc(l));
          if (m) { go('log:' + m); setTimeout(() => { const lv = mid.querySelector('.evv-lv'); if (lv) lv.focus({ preventScroll: true }); }, 30); return; }
        }
        render();
      },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.eventvwr = {
    title: 'Event Viewer',
    short: 'Event Viewer',
    icon: APPICON,
    size: [0.86, 0.86],
    kind: 'System',
    keywords: ['event viewer', 'eventvwr', 'eventvwr.msc', 'events', 'event log', 'logs', 'security log', 'audit', '4740', '4625', 'lockout'],
    desktop: true,
    hidden: false,
    mount,
  };
})();
