// sec.js: everything on the Mochi Co. network that isn't Active Directory.
// Event logs, the Windows Firewall on DC01, email and the Mochi Security Center (portal),
// coworkers' own PCs (processes, startup apps, installed apps, Windows Security),
// Group Policy, and the file shares on DC01.
// It all lives inside the same world object as AD (w), so saving, "Reset server" and the grader just work.
// Apps and PowerShell must change things through the helpers here, never by poking the data,
// because the helpers write the change log the grader reads (w.log).
(function () {
  'use strict';
  const A = window.AD;
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  function rng(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647) / 2147483647; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const hex = (n, r) => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join('').toUpperCase();

  // ---------------- addresses ----------------
  const IP = {
    'DC01': '10.0.0.10', 'BAKERY-PC-01': '10.0.0.21', 'FRONT-PC-01': '10.0.0.22', 'FRONT-PC-02': '10.0.0.23', 'OFFICE-PC-01': '10.0.0.24',
    'OFFICE-PC-02': '10.0.0.25', 'IT-PC-01': '10.0.0.26', 'LAPTOP-01': '10.0.0.31', 'LAPTOP-02': '10.0.0.32', 'LAPTOP-03': '10.0.0.33',
    'LAPTOP-04': '10.0.0.34', 'LAPTOP-05': '10.0.0.35', 'LAPTOP-06': '10.0.0.36', 'LAPTOP-07': '10.0.0.37', 'LAPTOP-08': '10.0.0.38',
    'LAPTOP-09': '10.0.0.39', 'LAPTOP-10': '10.0.0.40',
  };
  // Bad guys only use the "documentation" address ranges (192.0.2.x, 198.51.100.x, 203.0.113.x): real-looking, never real.
  const BAD = { spray: '203.0.113.66', jellyLogin: '203.0.113.9', phishMta: '198.51.100.77', c2: '192.0.2.150', miner: '192.0.2.88', vendor: '198.51.100.14' };
  // which PC each person usually signs in from
  const HOME_PC = { kbyteworth: 'IT-PC-01', mmallow: 'LAPTOP-01', dbao: 'OFFICE-PC-01', snibbles: 'OFFICE-PC-02', jjellybean: 'LAPTOP-05', bhopkins: 'BAKERY-PC-01',
    bhoneypaw: 'BAKERY-PC-01', cchurro: 'BAKERY-PC-01', mmatcha: 'BAKERY-PC-01', mwhiskers: 'FRONT-PC-01', pribbitson: 'FRONT-PC-02', llatte: 'FRONT-PC-01', ttaro: 'FRONT-PC-02',
    hnutmeg: 'FRONT-PC-01', wquackley: 'LAPTOP-03', zsprinkle: 'LAPTOP-04', tcrumble: 'BAKERY-PC-01', ndashwood: 'LAPTOP-06' };

  // ---------------- change log (same shape as AD's) ----------------
  function stamp(w, id, op, by, detail) {
    w.log.push({ t: Date.now(), op, id, by: by || 'gui', d: detail || '' });
    if (w.log.length > 800) w.log.splice(0, w.log.length - 800);
  }
  function read(w, id, by) { stamp(w, id, 'read', by); }

  // ================================================================
  // EVENT LOGS
  // ================================================================
  // An event is stored small: { r: record id, log, id: event id, t, d: { ...data } }.
  // Everything else (level, source, task, message) comes from its template.
  const SEC_SRC = 'Microsoft-Windows-Security-Auditing';
  const LOGON_TYPES = { 2: 'Interactive', 3: 'Network', 7: 'Unlock', 10: 'RemoteInteractive' };
  const sidOf = (d, k) => d[k + 'Sid'] || (d[k] && d[k] !== '-' ? `MOCHI\\${d[k]}` : 'NULL SID');
  const EVT = {
    // ---- Security ----
    4624: { log: 'Security', task: 'Logon', kw: 'Audit Success', title: 'An account was successfully logged on.',
      msg: d => `An account was successfully logged on.

Subject:
	Security ID:		${d.subj ? 'MOCHI\\' + d.subj : 'NULL SID'}
	Account Name:		${d.subj || '-'}
	Account Domain:		${d.subj ? 'MOCHI' : '-'}
	Logon ID:		0x0

Logon Information:
	Logon Type:		${d.type || 3}
	Restricted Admin Mode:	-
	Virtual Account:		No
	Elevated Token:		${d.admin ? 'Yes' : 'No'}

Impersonation Level:		Impersonation

New Logon:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x3E7A21'}
	Linked Logon ID:		0x0
	Network Account Name:	-
	Network Account Domain:	-
	Logon GUID:		{00000000-0000-0000-0000-000000000000}

Process Information:
	Process ID:		0x0
	Process Name:		-

Network Information:
	Workstation Name:	${d.ws || '-'}
	Source Network Address:	${d.ip || '-'}
	Source Port:		${d.port || 0}

Detailed Authentication Information:
	Logon Process:		${d.type === 10 ? 'User32' : 'Kerberos'}
	Authentication Package:	${d.type === 10 ? 'Negotiate' : 'Kerberos'}
	Transited Services:	-
	Package Name (NTLM only):	-
	Key Length:		0

This event is generated when a logon session is created. It is generated on the computer that was accessed.` },
    4625: { log: 'Security', task: 'Logon', kw: 'Audit Failure', title: 'An account failed to log on.',
      msg: d => `An account failed to log on.

Subject:
	Security ID:		NULL SID
	Account Name:		-
	Account Domain:		-
	Logon ID:		0x0

Logon Type:			${d.type || 3}

Account For Which Logon Failed:
	Security ID:		NULL SID
	Account Name:		${d.user}
	Account Domain:		${d.domain || 'MOCHI'}

Failure Information:
	Failure Reason:		${d.sub === '0xC0000234' ? 'The referenced account is currently locked out and may not be logged on to.' : 'Unknown user name or bad password.'}
	Status:			${d.sub === '0xC0000234' ? '0xC0000234' : '0xC000006D'}
	Sub Status:		${d.sub || '0xC000006A'}

Process Information:
	Caller Process ID:	0x0
	Caller Process Name:	-

Network Information:
	Workstation Name:	${d.ws || '-'}
	Source Network Address:	${d.ip || '-'}
	Source Port:		${d.port || 0}

Detailed Authentication Information:
	Logon Process:		NtLmSsp
	Authentication Package:	NTLM
	Transited Services:	-
	Package Name (NTLM only):	-
	Key Length:		0

This event is generated when a logon request fails. It is generated on the computer where access was attempted.` },
    4634: { log: 'Security', task: 'Logoff', kw: 'Audit Success', title: 'An account was logged off.',
      msg: d => `An account was logged off.

Subject:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x3E7A21'}

Logon Type:			${d.type || 3}

This event is generated when a logon session is destroyed. It may be positively correlated with a logon event using the Logon ID value.` },
    4672: { log: 'Security', task: 'Special Logon', kw: 'Audit Success', title: 'Special privileges assigned to new logon.',
      msg: d => `Special privileges assigned to new logon.

Subject:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x3E7A21'}

Privileges:		SeSecurityPrivilege
			SeBackupPrivilege
			SeRestorePrivilege
			SeTakeOwnershipPrivilege
			SeDebugPrivilege
			SeSystemEnvironmentPrivilege
			SeLoadDriverPrivilege
			SeImpersonatePrivilege
			SeEnableDelegationPrivilege` },
    4776: { log: 'Security', task: 'Credential Validation', kw: 'Audit Success', title: 'The computer attempted to validate the credentials for an account.',
      msg: d => `The computer attempted to validate the credentials for an account.

Authentication Package:	MICROSOFT_AUTHENTICATION_PACKAGE_V1_0
Logon Account:	${d.user}
Source Workstation:	${d.ws || '-'}
Error Code:	${d.err || '0x0'}` },
    4740: { log: 'Security', task: 'User Account Management', kw: 'Audit Success', title: 'A user account was locked out.',
      msg: d => `A user account was locked out.

Subject:
	Security ID:		SYSTEM
	Account Name:		DC01$
	Account Domain:		MOCHI
	Logon ID:		0x3E7

Account That Was Locked Out:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}

Additional Information:
	Caller Computer Name:	${d.caller}` },
    4767: { log: 'Security', task: 'User Account Management', kw: 'Audit Success', title: 'A user account was unlocked.',
      msg: d => `A user account was unlocked.

Subject:
	Security ID:		MOCHI\\${d.subj}
	Account Name:		${d.subj}
	Account Domain:		MOCHI
	Logon ID:		0x41A2C

Target Account:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}
	Account Domain:		MOCHI` },
    4720: { log: 'Security', task: 'User Account Management', kw: 'Audit Success', title: 'A user account was created.',
      msg: d => `A user account was created.

Subject:
	Security ID:		MOCHI\\${d.subj}
	Account Name:		${d.subj}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x8A41F2'}

New Account:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}
	Account Domain:		MOCHI

Attributes:
	SAM Account Name:	${d.user}
	Display Name:		<value not set>
	User Principal Name:	-
	Home Directory:		<value not set>
	Home Drive:		<value not set>
	Script Path:		<value not set>
	Profile Path:		<value not set>
	User Workstations:	<value not set>
	Password Last Set:	<never>
	Account Expires:		<never>
	Primary Group ID:	513
	Allowed To Delegate To:	-
	Old UAC Value:		0x0
	New UAC Value:		0x15
	User Account Control:
		Account Disabled
		'Password Not Required' - Enabled
		'Normal Account' - Enabled
	User Parameters:	<value not set>
	SID History:		-
	Logon Hours:		All` },
    4722: { log: 'Security', task: 'User Account Management', kw: 'Audit Success', title: 'A user account was enabled.',
      msg: d => `A user account was enabled.

Subject:
	Security ID:		MOCHI\\${d.subj}
	Account Name:		${d.subj}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x8A41F2'}

Target Account:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}
	Account Domain:		MOCHI` },
    4724: { log: 'Security', task: 'User Account Management', kw: 'Audit Success', title: 'An attempt was made to reset an account\'s password.',
      msg: d => `An attempt was made to reset an account's password.

Subject:
	Security ID:		MOCHI\\${d.subj}
	Account Name:		${d.subj}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x8A41F2'}

Target Account:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}
	Account Domain:		MOCHI` },
    4725: { log: 'Security', task: 'User Account Management', kw: 'Audit Success', title: 'A user account was disabled.',
      msg: d => `A user account was disabled.

Subject:
	Security ID:		MOCHI\\${d.subj}
	Account Name:		${d.subj}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x41A2C'}

Target Account:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.user}
	Account Domain:		MOCHI` },
    4728: { log: 'Security', task: 'Security Group Management', kw: 'Audit Success', title: 'A member was added to a security-enabled global group.',
      msg: d => `A member was added to a security-enabled global group.

Subject:
	Security ID:		MOCHI\\${d.subj}
	Account Name:		${d.subj}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x8A41F2'}

Member:
	Security ID:		MOCHI\\${d.user}
	Account Name:		${d.memberDn || 'CN=' + d.user + ',CN=Users,DC=mochi,DC=local'}

Group:
	Security ID:		MOCHI\\${d.group}
	Group Name:		${d.group}
	Group Domain:		MOCHI

Additional Information:
	Privileges:		-` },
    4732: { log: 'Security', task: 'Security Group Management', kw: 'Audit Success', title: 'A member was added to a security-enabled local group.',
      msg: d => `A member was added to a security-enabled local group.

Subject:
	Security ID:		MOCHI\\${d.subj}
	Account Name:		${d.subj}
	Account Domain:		MOCHI
	Logon ID:		${d.lid || '0x8A41F2'}

Member:
	Security ID:		MOCHI\\${d.user}
	Account Name:		-

Group:
	Security ID:		BUILTIN\\${d.group}
	Group Name:		${d.group}
	Group Domain:		Builtin` },
    1102: { log: 'Security', src: 'Microsoft-Windows-Eventlog', task: 'Log clear', kw: 'Audit Success', title: 'The audit log was cleared.',
      msg: d => `The audit log was cleared.
Subject:
	Security ID:	MOCHI\\${d.subj}
	Account Name:	${d.subj}
	Domain Name:	MOCHI
	Logon ID:	${d.lid || '0x8A41F2'}` },
    // ---- System ----
    7036: { log: 'System', src: 'Service Control Manager', level: 'Information', task: 'None', title: 'A service changed state.',
      msg: d => `The ${d.svc} service entered the ${d.state || 'running'} state.` },
    7045: { log: 'System', src: 'Service Control Manager', level: 'Information', task: 'None', title: 'A service was installed in the system.',
      msg: d => `A service was installed in the system.

Service Name:  ${d.svc}
Service File Name:  ${d.file}
Service Type:  user mode service
Service Start Type:  auto start
Service Account:  LocalSystem` },
    6013: { log: 'System', src: 'EventLog', level: 'Information', task: 'None', title: 'System uptime.', msg: d => `The system uptime is ${d.secs || 864213} seconds.` },
    1014: { log: 'System', src: 'Microsoft-Windows-DNS-Client', level: 'Warning', task: '(1014)', title: 'Name resolution timed out.',
      msg: d => `Name resolution for the name ${d.name || 'wpad.mochi.local'} timed out after none of the configured DNS servers responded.` },
    5719: { log: 'System', src: 'NETLOGON', level: 'Error', task: 'None', title: 'No Domain Controller is available.',
      msg: () => 'This computer was not able to set up a secure session with a domain controller in domain MOCHI due to the following:\nThe remote procedure call was cancelled.\nThis may lead to authentication problems. Make sure that this computer is connected to the network.' },
    16: { log: 'System', src: 'Microsoft-Windows-Kernel-General', level: 'Information', task: 'None', title: 'Registry hive access history.', msg: () => 'The access history in hive \\??\\C:\\Windows\\ServiceProfiles\\NetworkService\\NTUSER.DAT was cleared updating 6 keys and creating 2 modified pages.' },
    // ---- Application ----
    1000: { log: 'Application', src: 'Application Error', level: 'Error', task: '(100)', title: 'Application crashed.',
      msg: d => `Faulting application name: ${d.app || 'MochiPOS.exe'}, version: 3.2.1.0, time stamp: 0x6743a1f2\nFaulting module name: ucrtbase.dll, version: 10.0.26100.1, time stamp: 0x2a5c1b4e\nException code: 0xc0000409\nFault offset: 0x00000000000a1b2c\nFaulting process id: 0x1F24` },
    16384: { log: 'Application', src: 'Microsoft-Windows-Security-SPP', level: 'Information', task: 'None', title: 'Software Protection restart scheduled.', msg: () => 'Successfully scheduled Software Protection service for re-start at 2026-12-07T09:12:44Z. Reason: RulesEngine.' },
    11707: { log: 'Application', src: 'MsiInstaller', level: 'Information', task: 'None', title: 'Installation completed.', msg: d => `Product: ${d.app || 'Mochi POS Sync Agent'} -- Installation completed successfully.` },
    1001: { log: 'Application', src: 'Windows Error Reporting', level: 'Information', task: 'None', title: 'Fault bucket.', msg: () => 'Fault bucket , type 0\nEvent Name: APPCRASH\nResponse: Not available\nCab Id: 0' },
    // ---- Directory Service / DNS Server (Applications and Services Logs) ----
    1644: { log: 'Directory Service', src: 'ActiveDirectory_DomainService', level: 'Information', task: 'Field Engineering', title: 'LDAP search.', msg: () => 'Internal event: A client issued a search operation with the following options.\n\nClient:\n10.0.0.26:52114\nStarting node:\nDC=mochi,DC=local\nFilter:\n(&(objectClass=user)(sAMAccountName=*))' },
    2887: { log: 'Directory Service', src: 'ActiveDirectory_DomainService', level: 'Warning', task: 'LDAP Interface', title: 'Unsigned LDAP binds.', msg: () => 'During the previous 24 hour period, some clients attempted to perform LDAP binds that were either:\n(1) A SASL (Negotiate, Kerberos, NTLM, or Digest) LDAP bind that did not request signing (integrity validation), or\n(2) A LDAP simple bind that was performed on a clear text (non-SSL/TLS-encrypted) connection\n\nNumber of simple binds performed without SSL/TLS: 0\nNumber of Negotiate/Kerberos/NTLM/Digest binds performed without signing: 4' },
    2: { log: 'DNS Server', src: 'Microsoft-Windows-DNS-Server-Service', level: 'Information', task: 'None', title: 'DNS server started.', msg: () => 'The DNS server has started.' },
    4013: { log: 'DNS Server', src: 'Microsoft-Windows-DNS-Server-Service', level: 'Warning', task: 'None', title: 'Waiting for AD.', msg: () => 'The DNS server is waiting for Active Directory Domain Services (AD DS) to signal that the initial synchronization of the directory has been completed.' },
    400: { log: 'Windows PowerShell', src: 'PowerShell', level: 'Information', task: 'Engine Lifecycle', title: 'Engine state changed.', msg: () => 'Engine state is changed from None to Available.\n\nDetails:\n\tNewEngineState=Available\n\tPreviousEngineState=None\n\n\tHostName=ConsoleHost\n\tHostVersion=5.1.26100.1\n\tHostApplication=C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe' },
  };
  const LOGS = {
    windows: ['Application', 'Security', 'Setup', 'System', 'Forwarded Events'],
    services: ['Active Directory Web Services', 'DFS Replication', 'Directory Service', 'DNS Server', 'Hardware Events', 'Key Management Service', 'Windows PowerShell'],
  };
  function evInfo(e) { // everything Event Viewer and Get-WinEvent show for one event
    const T = EVT[e.id] || { log: e.log, title: 'Event', msg: () => '' };
    const level = T.level || 'Information';
    return {
      record: e.r, log: e.log, id: e.id, t: e.t, level, keywords: T.kw || 'Classic', source: e.src || T.src || (e.log === 'Security' ? SEC_SRC : e.log),
      task: T.task || 'None', computer: e.computer || 'DC01.mochi.local', user: e.log === 'Security' ? 'N/A' : (e.user || 'N/A'), opcode: 'Info',
      title: T.title, message: T.msg(e.d || {}), data: e.d || {},
    };
  }
  function addEvent(w, log, id, t, d, extra) {
    const e = Object.assign({ r: w.evRec++, log, id, t, d: d || {} }, extra || {});
    w.events.push(e);
    return e;
  }
  function eventsOf(w, log) { return w.events.filter(e => e.log === log).sort((a, b) => b.t - a.t || b.r - a.r); }
  function clearLog(w, log, by) { w.events = w.events.filter(e => e.log !== log); if (log === 'Security') addEvent(w, 'Security', 1102, Date.now(), { subj: 'Administrator' }); stamp(w, 'evt:' + log, 'clear', by); }

  // ordinary background noise: people logging on and off all day, services, and a little DNS grumbling
  function noise(w, r, now) {
    const people = Object.keys(HOME_PC).filter(s => A.user(w, s));
    let t = now - 2 * DAY;
    while (t < now - 20 * MIN) {
      t += Math.floor(4 * MIN + r() * 18 * MIN);
      const h = new Date(t).getHours();
      if (h < 6 || h > 21) { if (r() < 0.85) continue; } // quiet at night
      const sam = pick(r, people), ws = HOME_PC[sam], lid = '0x' + hex(6, r);
      const k = r();
      if (k < 0.5) {
        addEvent(w, 'Security', 4776, t - 400, { user: sam, ws });
        addEvent(w, 'Security', 4624, t, { user: sam, ws, ip: IP[ws], type: 3, lid, port: 49152 + Math.floor(r() * 15000) });
        addEvent(w, 'Security', 4634, t + 2 * MIN + Math.floor(r() * 30 * MIN), { user: sam, lid, type: 3 });
      } else if (k < 0.62) {
        addEvent(w, 'Security', 4624, t, { user: 'kbyteworth', ws: 'IT-PC-01', ip: IP['IT-PC-01'], type: 3, lid, admin: true });
        addEvent(w, 'Security', 4672, t + 1, { user: 'kbyteworth', lid });
      } else if (k < 0.7) {
        addEvent(w, 'Security', 4625, t, { user: sam, ws, ip: IP[ws], type: 3, sub: '0xC000006A' }); // one typo, totally normal
        addEvent(w, 'Security', 4624, t + 40000, { user: sam, ws, ip: IP[ws], type: 3, lid });
      } else if (k < 0.82) {
        addEvent(w, 'System', 7036, t, { svc: pick(r, ['Windows Update', 'Background Intelligent Transfer Service', 'Windows Modules Installer', 'Microsoft Defender Antivirus Network Inspection Service', 'Delivery Optimization', 'Windows Error Reporting Service']), state: pick(r, ['running', 'stopped']) });
      } else if (k < 0.86) {
        addEvent(w, 'System', 1014, t, { name: pick(r, ['wpad.mochi.local', 'login.mochi-pos.example', 'time.windows.com']) });
      } else if (k < 0.9) {
        addEvent(w, 'Application', pick(r, [16384, 1001, 16384]), t, {});
      } else if (k < 0.94) {
        addEvent(w, 'Directory Service', 1644, t, {});
      } else {
        addEvent(w, 'Security', 4624, t, { user: sam, ws, ip: IP[ws], type: 3, lid });
      }
    }
    addEvent(w, 'System', 6013, now - 3 * HOUR, { secs: 864213 });
    addEvent(w, 'Application', 1000, now - 30 * HOUR, { app: 'MochiPOS.exe' });
    addEvent(w, 'Application', 11707, now - 40 * HOUR, { app: 'Mochi POS Sync Agent' });
    addEvent(w, 'Directory Service', 2887, now - 20 * HOUR, {});
    addEvent(w, 'DNS Server', 2, now - 10 * DAY, {}); addEvent(w, 'DNS Server', 4013, now - 10 * DAY - 2000, {});
    addEvent(w, 'Windows PowerShell', 400, now - 5 * HOUR, {});
  }

  // ================================================================
  // WINDOWS DEFENDER FIREWALL (on DC01)
  // ================================================================
  // rule: { id, name, group, dir:'in'|'out', profile:'All'|'Domain'|'Private'|'Public'|'Domain, Private'..., enabled, action:'Allow'|'Block',
  //         program:'Any'|path, service:'Any'|name, protocol:'TCP'|'UDP'|'ICMPv4'|'Any', localPort:'Any'|'389'|..., remotePort:'Any',
  //         localAddr:'Any', remoteAddr:'Any'|'LocalSubnet'|'203.0.113.66'|'10.0.0.0/24'|'a, b', desc, sys: predefined rule? }
  const FW_IN = [
    ['Active Directory Domain Controller - Echo Request (ICMPv4-In)', 'Active Directory Domain Services', 'ICMPv4', 'Any', 'System'],
    ['Active Directory Domain Controller - LDAP (TCP-In)', 'Active Directory Domain Services', 'TCP', '389', '%systemroot%\\System32\\lsass.exe'],
    ['Active Directory Domain Controller - LDAP (UDP-In)', 'Active Directory Domain Services', 'UDP', '389', '%systemroot%\\System32\\lsass.exe'],
    ['Active Directory Domain Controller - LDAP for Global Catalog (TCP-In)', 'Active Directory Domain Services', 'TCP', '3268', '%systemroot%\\System32\\lsass.exe'],
    ['Active Directory Domain Controller - Secure LDAP (TCP-In)', 'Active Directory Domain Services', 'TCP', '636', '%systemroot%\\System32\\lsass.exe'],
    ['Active Directory Domain Controller - SAM/LSA (NP-TCP-In)', 'Active Directory Domain Services', 'TCP', '445', 'System'],
    ['Active Directory Domain Controller - W32Time (NTP-UDP-In)', 'Active Directory Domain Services', 'UDP', '123', '%systemroot%\\System32\\svchost.exe'],
    ['Active Directory Domain Controller (RPC)', 'Active Directory Domain Services', 'TCP', 'RPC Dynamic Ports', '%systemroot%\\System32\\lsass.exe'],
    ['Active Directory Domain Controller (RPC-EPMAP)', 'Active Directory Domain Services', 'TCP', 'RPC Endpoint Mapper', '%systemroot%\\System32\\svchost.exe'],
    ['Kerberos Key Distribution Center (TCP-In)', 'Kerberos Key Distribution Center', 'TCP', '88', '%systemroot%\\System32\\lsass.exe'],
    ['Kerberos Key Distribution Center (UDP-In)', 'Kerberos Key Distribution Center', 'UDP', '88', '%systemroot%\\System32\\lsass.exe'],
    ['Kerberos Key Distribution Center - PCR (TCP-In)', 'Kerberos Key Distribution Center', 'TCP', '464', '%systemroot%\\System32\\lsass.exe'],
    ['DNS (TCP, Incoming)', 'DNS Service', 'TCP', '53', '%systemroot%\\System32\\dns.exe'],
    ['DNS (UDP, Incoming)', 'DNS Service', 'UDP', '53', '%systemroot%\\System32\\dns.exe'],
    ['Core Networking - Dynamic Host Configuration Protocol (DHCP-In)', 'Core Networking', 'UDP', '68', '%SystemRoot%\\system32\\svchost.exe'],
    ['Core Networking - Internet Group Management Protocol (IGMP-In)', 'Core Networking', 'IGMP', 'Any', 'System'],
    ['Core Networking - Destination Unreachable (ICMPv6-In)', 'Core Networking', 'ICMPv6', 'Any', 'System'],
    ['File and Printer Sharing (SMB-In)', 'File and Printer Sharing', 'TCP', '445', 'System'],
    ['File and Printer Sharing (Echo Request - ICMPv4-In)', 'File and Printer Sharing', 'ICMPv4', 'Any', 'Any'],
    ['Remote Desktop - User Mode (TCP-In)', 'Remote Desktop', 'TCP', '3389', '%SystemRoot%\\system32\\svchost.exe', { remoteAddr: 'LocalSubnet' }],
    ['Remote Desktop - User Mode (UDP-In)', 'Remote Desktop', 'UDP', '3389', '%SystemRoot%\\system32\\svchost.exe', { remoteAddr: 'LocalSubnet' }],
    ['Remote Desktop - Shadow (TCP-In)', 'Remote Desktop', 'TCP', 'Any', '%SystemRoot%\\system32\\RdpSa.exe', { enabled: false }],
    ['Windows Remote Management (HTTP-In)', 'Windows Remote Management', 'TCP', '5985', 'System'],
    ['Remote Event Log Management (RPC)', 'Remote Event Log Management', 'TCP', 'RPC Dynamic Ports', '%SystemRoot%\\system32\\svchost.exe', { enabled: false }],
    ['Remote Scheduled Tasks Management (RPC)', 'Remote Scheduled Tasks Management', 'TCP', 'RPC Dynamic Ports', '%SystemRoot%\\system32\\svchost.exe', { enabled: false }],
    ['Windows Management Instrumentation (WMI-In)', 'Windows Management Instrumentation (WMI)', 'TCP', 'Any', '%SystemRoot%\\system32\\svchost.exe', { enabled: false }],
    ['Mochi POS Sync (TCP-In)', '', 'TCP', '8443', 'C:\\Program Files\\Mochi\\PosSync\\PosSync.exe', { remoteAddr: '10.0.0.0/24', profile: 'Domain', sys: false, desc: 'Lets the cash registers send the day\'s sales to DC01. Made by Kiwi.' }],
  ];
  const FW_OUT = [
    ['Active Directory Domain Controller (TCP-Out)', 'Active Directory Domain Services', 'TCP', 'Any', '%systemroot%\\System32\\lsass.exe'],
    ['Active Directory Domain Controller (UDP-Out)', 'Active Directory Domain Services', 'UDP', 'Any', '%systemroot%\\System32\\lsass.exe'],
    ['Core Networking - DNS (UDP-Out)', 'Core Networking', 'UDP', 'Any', '%SystemRoot%\\system32\\svchost.exe', { remotePort: '53' }],
    ['Core Networking - Dynamic Host Configuration Protocol (DHCP-Out)', 'Core Networking', 'UDP', 'Any', '%SystemRoot%\\system32\\svchost.exe', { remotePort: '67' }],
    ['Core Networking - IPHTTPS (TCP-Out)', 'Core Networking', 'TCP', 'Any', 'System', { remotePort: 'IPHTTPS' }],
    ['DNS (TCP, Outgoing)', 'DNS Service', 'TCP', 'Any', '%systemroot%\\System32\\dns.exe'],
    ['DNS (UDP, Outgoing)', 'DNS Service', 'UDP', 'Any', '%systemroot%\\System32\\dns.exe'],
    ['File and Printer Sharing (SMB-Out)', 'File and Printer Sharing', 'TCP', 'Any', 'System', { remotePort: '445' }],
    ['Windows Remote Management (HTTP-Out)', 'Windows Remote Management', 'TCP', 'Any', 'System', { remotePort: '5985', enabled: false }],
  ];
  function fwSeed(w) {
    w.fw = { profiles: { Domain: { on: true, inbound: 'Block', outbound: 'Allow' }, Private: { on: true, inbound: 'Block', outbound: 'Allow' }, Public: { on: true, inbound: 'Block', outbound: 'Allow' } }, rules: [], next: 1 };
    const add = (dir, [name, group, protocol, port, program, extra]) => {
      const portKey = dir === 'in' ? 'localPort' : 'remotePort';
      w.fw.rules.push(Object.assign({ id: 'fw' + (w.fw.next++), name, group, dir, profile: 'All', enabled: true, action: 'Allow', program, service: 'Any', protocol,
        localPort: 'Any', remotePort: 'Any', [portKey]: port, localAddr: 'Any', remoteAddr: 'Any', desc: `${dir === 'in' ? 'Inbound' : 'Outbound'} rule for ${group || 'this app'}.`, sys: true, created: 0 }, extra || {}));
    };
    FW_IN.forEach(x => add('in', x)); FW_OUT.forEach(x => add('out', x));
  }
  // Does a rule's address field cover an IP? Supports Any, LocalSubnet, single IPs, a-b ranges, CIDR, and comma lists.
  function ip4(s) { const m = String(s).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; }
  function addrCovers(spec, ip) {
    const n = ip4(ip); if (n == null) return false;
    for (let part of String(spec || 'Any').split(',')) {
      part = part.trim();
      if (!part) continue;
      if (/^any$/i.test(part)) return true;
      if (/^localsubnet$/i.test(part)) { if ((n >>> 8) === (ip4('10.0.0.0') >>> 8)) return true; continue; }
      if (part.includes('/')) { const [base, bits] = part.split('/'); const b = ip4(base), k = Number(bits); if (b == null || !(k >= 0 && k <= 32)) continue; const mask = k === 0 ? 0 : (~0 << (32 - k)) >>> 0; if (((n & mask) >>> 0) === ((b & mask) >>> 0)) return true; continue; }
      if (part.includes('-')) { const [a, z] = part.split('-').map(ip4); if (a != null && z != null && n >= a && n <= z) return true; continue; }
      if (ip4(part) === n) return true;
    }
    return false;
  }
  function validAddrList(spec) { // for the wizard and New-NetFirewallRule
    return String(spec).split(',').map(s => s.trim()).filter(Boolean).every(p => /^any$/i.test(p) || /^localsubnet$/i.test(p) || ip4(p) != null ||
      (/^[\d.]+\/\d{1,2}$/.test(p) && ip4(p.split('/')[0]) != null && +p.split('/')[1] <= 32) || (/^[\d.]+-[\d.]+$/.test(p) && p.split('-').every(x => ip4(x) != null)));
  }
  // Would DC01 drop traffic to/from ip? Block rules win over allow rules (like the real thing).
  // Without a port, the rule has to block every port and protocol (a full block of that address).
  const portList = s => String(s || 'Any').split(',').map(x => x.trim());
  function fwBlocks(w, ip, dir, port) {
    dir = dir || 'in';
    const pk = dir === 'in' ? 'localPort' : 'remotePort';
    return w.fw.rules.some(r => r.enabled && r.dir === dir && r.action === 'Block' && addrCovers(r.remoteAddr, ip) && (r.program === 'Any' || !r.program) &&
      (port == null ? (r.protocol === 'Any' && r[pk] === 'Any') : ((r.protocol === 'Any' || r.protocol === 'TCP') && (r[pk] === 'Any' || portList(r[pk]).includes(String(port))))));
  }
  // Is a port reachable from ip through an enabled allow rule (and not blocked)?
  function fwAllows(w, ip, port) {
    if (fwBlocks(w, ip, 'in', port)) return false;
    // ICMP/IGMP rules have no ports, so they never open a TCP or UDP port.
    return w.fw.rules.some(r => r.enabled && r.dir === 'in' && r.action === 'Allow' && /^(Any|TCP|UDP)$/i.test(r.protocol || 'Any') && addrCovers(r.remoteAddr, ip) && (r.localPort === 'Any' || portList(r.localPort).includes(String(port))));
  }
  const fwRule = (w, id) => w.fw.rules.find(r => r.id === id) || null;
  function fwAdd(w, spec, by) {
    const r = Object.assign({ id: 'fw' + (w.fw.next++), name: 'New Rule', group: '', dir: 'in', profile: 'All', enabled: true, action: 'Allow', program: 'Any', service: 'Any', protocol: 'Any',
      localPort: 'Any', remotePort: 'Any', localAddr: 'Any', remoteAddr: 'Any', desc: '', sys: false, created: Date.now() }, spec);
    w.fw.rules.push(r); stamp(w, 'fw:' + r.id, 'create', by, r.name);
    return r;
  }
  function fwSet(w, r, attrs, by) {
    const ch = Object.keys(attrs).filter(k => r[k] !== attrs[k]);
    if (!ch.length) return;
    for (const k of ch) r[k] = attrs[k];
    stamp(w, 'fw:' + r.id, ch.length === 1 && ch[0] === 'enabled' ? (r.enabled ? 'enable' : 'disable') : 'set', by, ch.join(','));
  }
  function fwRemove(w, r, by) { w.fw.rules = w.fw.rules.filter(x => x !== r); stamp(w, 'fw:' + r.id, 'delete', by, r.name); }

  // ================================================================
  // MOCHI SECURITY CENTER (email security, devices, alerts)
  // ================================================================
  // message: { id, camp (campaign: copies of one email share it), box (mailbox sam), folder:'Inbox'|'Junk Email'|'Deleted Items',
  //   from, fromName, replyTo, subject, t, body:[paragraphs], links:[{text,url}], attach:[{name,size}], ip, auth:{spf,dkim,dmarc},
  //   truth:'phish'|'clean' (hidden answer), reported:{by,t}|null, verdict:null|'phish'|'clean' (the analyst's call), clicked:bool, deleted:bool }
  function msgHeaders(m, w) {
    const to = m.box + '@mochi.local';
    const d = new Date(m.t).toUTCString().replace('GMT', '+0000');
    const ext = !/@mochi\.local$/i.test(m.from);
    return [
      `Received: from ${ext ? (m.helo || 'mail.' + m.from.split('@')[1]) : 'DC01.mochi.local'} (${m.ip || '10.0.0.10'}) by mx1.mochi.local with ESMTPS id ${m.id.toUpperCase()}8F2; ${d}`,
      `Authentication-Results: mx1.mochi.local; spf=${m.auth.spf} smtp.mailfrom=${m.from.split('@')[1]}; dkim=${m.auth.dkim} header.d=${m.from.split('@')[1]}; dmarc=${m.auth.dmarc} action=${m.auth.dmarc === 'fail' ? 'none' : 'none'} header.from=${m.from.split('@')[1]}`,
      `Received-SPF: ${m.auth.spf === 'pass' ? 'Pass' : m.auth.spf === 'fail' ? 'Fail' : 'None'} (mx1.mochi.local: domain of ${m.from.split('@')[1]} ${m.auth.spf === 'pass' ? 'designates' : 'does not designate'} ${m.ip || '10.0.0.10'} as permitted sender)`,
      `From: ${m.fromName ? `"${m.fromName}" ` : ''}<${m.from}>`,
      m.replyTo ? `Reply-To: <${m.replyTo}>` : null,
      `To: <${to}>`,
      `Subject: ${m.subject}`,
      `Date: ${d}`,
      `Message-ID: <${m.id}.${m.camp || 'x'}@${m.from.split('@')[1]}>`,
      `Return-Path: <${m.returnPath || m.from}>`,
      `X-Originating-IP: [${m.ip || '10.0.0.10'}]`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="b1_${m.id}"`,
      `X-MS-Exchange-Organization-SCL: ${m.truth === 'phish' ? 5 : 1}`,
    ].filter(Boolean).join('\n');
  }
  function addMsg(w, m) {
    const full = Object.assign({ id: 'm' + (w.portal.nextMsg++), camp: '', folder: 'Inbox', fromName: '', replyTo: '', links: [], attach: [], ip: '10.0.0.10',
      auth: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, truth: 'clean', reported: null, verdict: null, clicked: false, deleted: false, body: [] }, m);
    w.portal.msgs.push(full);
    return full;
  }
  function portalSeed(w, r, now) {
    w.portal = { msgs: [], rules: [], block: [], devices: [], alerts: [], nextMsg: 1, nextRule: 1, nextAlert: 1, signins: [] };
    const all = Object.keys(HOME_PC).filter(s => A.user(w, s));
    // everyday mail so Explorer has something real to search through
    const everyday = [
      { from: 'dbao@mochi.local', fromName: 'Dumpling Bao', subject: 'Reminder: timesheets due Friday', body: ['Hi everyone,', 'Friendly reminder that timesheets are due this Friday by 3 PM. Thank you!', 'Dumpling'], to: all },
      { from: 'mmallow@mochi.local', fromName: 'Marsha Mallow', subject: 'Winter menu tasting on Thursday!', body: ['Hello dears,', 'We\'re tasting the new winter menu on Thursday at 4 PM in the break room. Bring your appetite!', 'Marsha'], to: all },
      { from: 'orders@sugarsupply.example', fromName: 'Sugar Supply Co.', subject: 'Your order #88213 has shipped', body: ['Your order of 40 kg caster sugar has shipped and will arrive Tuesday.', 'Track it any time in your Sugar Supply account.'], ip: '198.51.100.201', to: ['bhoneypaw', 'dbao'] },
      { from: 'kbyteworth@mochi.local', fromName: 'Kiwi Byteworth', subject: 'Printer in the office is fixed', body: ['Hoo! The office printer is fixed. It was a paper jam. It\'s always a paper jam.', 'Kiwi'], to: ['dbao', 'snibbles', 'jjellybean', 'mmallow'] },
      { from: 'noreply@mochi-pos.example', fromName: 'Mochi POS', subject: 'Daily sales summary', body: ['Sales today: 412 orders. Top seller: strawberry daifuku.'], ip: '198.51.100.40', to: ['mmallow', 'llatte'] },
      { from: 'llatte@mochi.local', fromName: 'Lulu Latte', subject: 'Shift swap Saturday?', body: ['Anyone want to swap my Saturday morning shift? I have a dango-making class. Lulu'], to: ['pribbitson', 'ttaro', 'hnutmeg', 'mwhiskers'] },
    ];
    everyday.forEach((e, i) => {
      const camp = 'c-every-' + i, t = now - (i * 7 + 3) * HOUR;
      for (const box of e.to) addMsg(w, { camp, box, from: e.from, fromName: e.fromName, subject: e.subject, body: e.body, ip: e.ip || '10.0.0.10', t, auth: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, truth: 'clean' });
    });
    // devices (Microsoft Defender for Endpoint style inventory)
    for (const o of w.objects.filter(o => o.type === 'computer')) {
      w.portal.devices.push({ name: o.name, os: /Server/.test(o.os) ? 'Windows Server 2025' : 'Windows 11', ip: IP[o.name] || o.ip, user: Object.keys(HOME_PC).find(s => HOME_PC[s] === o.name) || (o.name === 'DC01' ? 'administrator' : ''),
        risk: 'No known risks', exposure: 'Low', health: 'Active', lastSeen: now - Math.floor(r() * 2 * HOUR), isolated: false, tags: /LAPTOP/.test(o.name) ? ['Laptop'] : o.name === 'DC01' ? ['Domain controller'] : [] });
    }
  }
  const msg = (w, id) => w.portal.msgs.find(m => m.id === id) || null;
  const campaign = (w, camp) => w.portal.msgs.filter(m => m.camp === camp);
  function setVerdict(w, m, v, by) { if (m.verdict === v) return; m.verdict = v; stamp(w, 'mail:' + m.id, 'verdict', by, v); }
  function softDelete(w, list, by) { for (const m of list) if (!m.deleted) { m.deleted = true; m.folder = 'Deleted Items'; stamp(w, 'mail:' + m.id, 'purge', by, m.subject); } }
  function restoreMsg(w, m, by) { if (!m.deleted) return; m.deleted = false; m.folder = 'Inbox'; stamp(w, 'mail:' + m.id, 'restore', by); }
  function blockAdd(w, value, kind, by, notes) {
    value = lc(String(value).trim()).replace(/^@/, '');
    if (!value) return null;
    if (w.portal.block.some(b => b.value === value)) return null;
    const b = { value, kind: kind || (value.includes('@') ? 'address' : 'domain'), action: 'Block', added: Date.now(), by: by === 'ps' ? 'Administrator (PowerShell)' : 'Administrator', expires: 'Never', notes: notes || '' };
    w.portal.block.push(b); stamp(w, 'block:' + value, 'create', by);
    return b;
  }
  function blockRemove(w, value, by) { value = lc(value); const n = w.portal.block.length; w.portal.block = w.portal.block.filter(b => b.value !== value); if (w.portal.block.length !== n) stamp(w, 'block:' + value, 'delete', by); }
  function isBlocked(w, addr) { addr = lc(addr); const dom = addr.split('@')[1] || addr; return w.portal.block.some(b => b.value === addr || b.value === dom || dom.endsWith('.' + b.value)); }
  const inboxRules = (w, sam) => w.portal.rules.filter(x => lc(x.box) === lc(sam));
  function ruleSet(w, rule, attrs, by) { const ch = Object.keys(attrs).filter(k => rule[k] !== attrs[k]); if (!ch.length) return; Object.assign(rule, attrs); stamp(w, 'mrule:' + rule.id, ch.includes('enabled') && ch.length === 1 ? (rule.enabled ? 'enable' : 'disable') : 'set', by); }
  function ruleRemove(w, rule, by) { w.portal.rules = w.portal.rules.filter(x => x !== rule); stamp(w, 'mrule:' + rule.id, 'delete', by, rule.name); }
  const device = (w, name) => w.portal.devices.find(d => lc(d.name) === lc(name)) || null;
  function isolate(w, d, on, by) { if (d.isolated === !!on) return; d.isolated = !!on; stamp(w, 'dev:' + d.name, on ? 'isolate' : 'release', by); }
  function alertSet(w, a, status, by) { if (a.status === status) return; a.status = status; stamp(w, 'alert:' + a.id, 'set', by, status); }
  function addAlert(w, a) { const x = Object.assign({ id: 'da' + (w.portal.nextAlert++), status: 'New', severity: 'Medium', category: 'Malware', t: Date.now(), device: '', user: '', story: [] }, a); w.portal.alerts.push(x); return x; }

  // ================================================================
  // COWORKERS' PCs (visited at their desks): processes, startup apps, installed apps, Windows Security
  // ================================================================
  // proc: { pid, name (what Task Manager shows), exe, group:'app'|'bg'|'win', cpu, mem (MB), disk, net, user, publisher, path, desc, status, crit (ending it crashes Windows), bad }
  function baseProcs(user, extraApps, r) {
    const P = [];
    let pid = 1000;
    const add = (name, exe, group, cpu, mem, o) => P.push(Object.assign({ pid: (pid += 4 + Math.floor(r() * 300)), name, exe, group, cpu, mem, disk: 0, net: 0, user: group === 'win' ? 'SYSTEM' : user,
      publisher: 'Microsoft Corporation', path: 'C:\\Windows\\System32\\' + exe, desc: name, status: '', crit: false, bad: false }, o || {}));
    add('Microsoft Edge', 'msedge.exe', 'app', 0.6, 312, { path: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' });
    add('Windows Explorer', 'explorer.exe', 'app', 0.2, 96, { path: 'C:\\Windows\\explorer.exe' });
    (extraApps || []).forEach(a => add(a[0], a[1], 'app', a[2], a[3], a[4]));
    add('Antimalware Service Executable', 'MsMpEng.exe', 'bg', 0.4, 188, { path: 'C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\4.18.24090.11-0\\MsMpEng.exe', user: 'SYSTEM' });
    add('Application Frame Host', 'ApplicationFrameHost.exe', 'bg', 0, 18);
    add('COM Surrogate', 'dllhost.exe', 'bg', 0, 4.2);
    add('CTF Loader', 'ctfmon.exe', 'bg', 0, 7.1);
    add('Microsoft OneDrive', 'OneDrive.exe', 'bg', 0, 22.4, { path: 'C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe' });
    add('Runtime Broker', 'RuntimeBroker.exe', 'bg', 0, 5.6);
    add('Search', 'SearchHost.exe', 'bg', 0, 41.2, { path: 'C:\\Windows\\SystemApps\\MicrosoftWindows.Client.CBS_cw5n1h2txyewy\\SearchHost.exe' });
    add('Start', 'StartMenuExperienceHost.exe', 'bg', 0, 33.8, { path: 'C:\\Windows\\SystemApps\\Microsoft.Windows.StartMenuExperienceHost_cw5n1h2txyewy\\StartMenuExperienceHost.exe' });
    add('Windows Security notification icon', 'SecurityHealthSystray.exe', 'bg', 0, 1.9);
    add('Windows Security Health Service', 'SecurityHealthService.exe', 'bg', 0, 3.4, { user: 'SYSTEM' });
    add('Spooler SubSystem App', 'spoolsv.exe', 'bg', 0, 6.3, { user: 'SYSTEM' });
    add('Service Host: Local System', 'svchost.exe', 'win', 0.1, 24.5);
    add('Service Host: Network Service', 'svchost.exe', 'win', 0, 9.8, { user: 'NETWORK SERVICE' });
    add('Service Host: DCOM Server Process Launcher', 'svchost.exe', 'win', 0, 12.1);
    add('Service Host: Windows Event Log', 'svchost.exe', 'win', 0, 8.7, { user: 'LOCAL SERVICE' });
    add('Client Server Runtime Process', 'csrss.exe', 'win', 0.1, 1.4, { crit: true });
    add('Client Server Runtime Process', 'csrss.exe', 'win', 0, 1.2, { crit: true });
    add('Desktop Window Manager', 'dwm.exe', 'win', 0.8, 58.3, { user: 'DWM-1' });
    add('Local Security Authority Process', 'lsass.exe', 'win', 0, 9.9, { crit: true });
    add('Registry', 'Registry', 'win', 0, 32.1, { path: '', crit: true });
    add('Services and Controller app', 'services.exe', 'win', 0, 5.4, { crit: true });
    add('System', 'System', 'win', 0.3, 0.1, { path: '', crit: true });
    add('System interrupts', 'Interrupts', 'win', 0.2, 0, { path: '', crit: true });
    add('Windows Logon Application', 'winlogon.exe', 'win', 0, 2.8, { crit: true });
    add('Windows Start-Up Application', 'wininit.exe', 'win', 0, 1.3, { crit: true });
    add('Console Window Host', 'conhost.exe', 'win', 0, 0.9);
    return P;
  }
  function basePc(name, user, r, o) {
    o = o || {};
    return {
      name, user, os: 'Windows 11 Pro', build: '26100.2605', cores: 4, ram: 16, model: o.model || 'Mochibook Air 14', boots: 0,
      procs: baseProcs(user, o.apps, r),
      startup: [
        { id: 'st1', name: 'Microsoft OneDrive', publisher: 'Microsoft Corporation', enabled: true, impact: 'High', cmd: '"C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe" /background' },
        { id: 'st2', name: 'Microsoft Edge', publisher: 'Microsoft Corporation', enabled: true, impact: 'Medium', cmd: '"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" --no-startup-window' },
        { id: 'st3', name: 'Windows Security notification icon', publisher: 'Microsoft Corporation', enabled: true, impact: 'Low', cmd: '%windir%\\system32\\SecurityHealthSystray.exe' },
        { id: 'st4', name: 'Realtek HD Audio Universal Service', publisher: 'Realtek Semiconductor', enabled: true, impact: 'Low', cmd: '"C:\\Windows\\System32\\RtkAudUService64.exe" -background' },
      ].concat(o.startup || []),
      apps: [
        { id: 'a1', name: 'Microsoft Edge', publisher: 'Microsoft Corporation', version: '131.0.2903.86', size: '', installed: '11/28/2026' },
        { id: 'a2', name: 'Microsoft 365 Apps for business - en-us', publisher: 'Microsoft Corporation', version: '16.0.18227.20162', size: '', installed: '10/14/2026' },
        { id: 'a3', name: 'Microsoft OneDrive', publisher: 'Microsoft Corporation', version: '24.226.1110.0004', size: '297 MB', installed: '11/20/2026' },
        { id: 'a4', name: 'Microsoft Teams', publisher: 'Microsoft Corporation', version: '24295.605.3225.8804', size: '1.08 GB', installed: '10/14/2026' },
        { id: 'a5', name: 'Realtek Audio Driver', publisher: 'Realtek Semiconductor Corp.', version: '6.0.9601.1', size: '', installed: '6/2/2026' },
      ].concat(o.apps2 || []),
      defender: { rtp: true, cloud: true, sample: true, tamper: true, defs: '1.421.1844.0', defsT: Date.now() - 3 * HOUR, lastScan: Date.now() - 26 * HOUR, lastScanType: 'Quick scan', lastScanFiles: 48211,
        threats: [], history: [], firewall: { Domain: true, Private: true, Public: true } },
    };
  }
  function pcsSeed(w, r) {
    w.pcs = {
      'BAKERY-PC-01': basePc('BAKERY-PC-01', 'bhoneypaw', r, { model: 'Mochi Kitchen Display', apps: [['Kitchen Display', 'KitchenDisplay.exe', 1.1, 142, { publisher: 'Mochi Co.', path: 'C:\\Program Files\\Mochi\\KitchenDisplay\\KitchenDisplay.exe' }]],
        startup: [{ id: 'st5', name: 'Kitchen Display', publisher: 'Mochi Co.', enabled: true, impact: 'Medium', cmd: '"C:\\Program Files\\Mochi\\KitchenDisplay\\KitchenDisplay.exe" --fullscreen' }],
        apps2: [{ id: 'a6', name: 'Kitchen Display', publisher: 'Mochi Co.', version: '2.4.0', size: '84.1 MB', installed: '3/9/2026' }] }),
      'OFFICE-PC-02': basePc('OFFICE-PC-02', 'snibbles', r, { model: 'Mochibook Air 14', apps: [['Canva', 'Canva.exe', 0.9, 402, { publisher: 'Canva Pty Ltd', path: 'C:\\Users\\snibbles\\AppData\\Local\\Programs\\Canva\\Canva.exe' }]],
        apps2: [{ id: 'a6', name: 'Canva', publisher: 'Canva Pty Ltd', version: '1.98.0', size: '412 MB', installed: '9/1/2026' }, { id: 'a7', name: 'GIMP 2.10.38', publisher: 'The GIMP Team', version: '2.10.38', size: '1.2 GB', installed: '9/3/2026' },
          { id: 'a8', name: 'VLC media player', publisher: 'VideoLAN', version: '3.0.21', size: '163 MB', installed: '9/3/2026' }] }),
    };
  }
  // DC01 itself, so Task Manager, Settings and Windows Security work on the server too (Windows Server 2025 has all three).
  function serverPc(r) {
    const pc = basePc('DC01', 'Administrator', r, { model: 'Mochi Rack Server R2' });
    Object.assign(pc, { os: 'Windows Server 2025 Datacenter', cores: 8, ram: 32 });
    pc.procs = pc.procs.filter(p => !/OneDrive|Teams/.test(p.name));
    let pid = Math.max(...pc.procs.map(p => p.pid));
    const svc = (name, exe, cpu, mem) => pc.procs.push({ pid: (pid += 8 + Math.floor(r() * 200)), name, exe, group: 'bg', cpu, mem, disk: 0, net: 0, user: 'SYSTEM', publisher: 'Microsoft Corporation', path: 'C:\\Windows\\System32\\' + exe, desc: name, status: '', crit: false, bad: false });
    svc('DNS Server', 'dns.exe', 0.2, 64.3); svc('DFS Replication', 'dfsrs.exe', 0.1, 21.8); svc('Active Directory Web Services', 'Microsoft.ActiveDirectory.WebServices.exe', 0, 38.5); svc('Intersite Messaging', 'ismserv.exe', 0, 3.1);
    pc.startup = pc.startup.filter(s => s.id === 'st3');
    pc.apps = pc.apps.filter(a => a.id === 'a1');
    return pc;
  }
  const procBy = (pc, pid) => pc.procs.find(p => p.pid === pid) || null;
  const pcCpu = pc => Math.min(100, pc.procs.reduce((s, p) => s + p.cpu, 0) + 3);
  // End task. A critical process "crashes" the PC: it reboots, every process comes back, and the change log notes it.
  function endTask(w, pcName, pid, by) {
    const pc = w.pcs[pcName], p = pc && procBy(pc, pid);
    if (!p) return { ok: false };
    if (p.crit) {
      pc.boots++;
      stamp(w, `pc:${pcName}:crash`, 'crash', by, p.exe);
      // after a restart, startup apps that are still enabled come back
      for (const s of pc.startup) if (s.enabled && s.proc && !pc.procs.some(x => x.bad && x.exe === s.proc.exe)) pc.procs.push(Object.assign({}, s.proc, { pid: 9000 + Math.floor(Math.random() * 900) }));
      return { ok: true, crashed: true };
    }
    pc.procs = pc.procs.filter(x => x !== p);
    stamp(w, `pc:${pcName}:proc:${p.exe.toLowerCase()}`, 'end', by, p.name);
    // A running service that keeps this program alive starts it again straight away (new PID).
    const keeper = (pc.svcs || []).find(s => s.status === 'Running' && s.spawns && lc(s.spawns.exe) === lc(p.exe));
    if (keeper) { pc.procs.push(Object.assign({}, p, { pid: p.pid + 4 + Math.floor(Math.random() * 400) })); return { ok: true, respawned: keeper.name }; }
    return { ok: true };
  }
  function setStartup(w, pcName, id, on, by) {
    const s = w.pcs[pcName].startup.find(x => x.id === id); if (!s || s.enabled === !!on) return;
    s.enabled = !!on; stamp(w, `pc:${pcName}:startup:${id}`, on ? 'enable' : 'disable', by, s.name);
  }
  function uninstall(w, pcName, id, by) {
    const pc = w.pcs[pcName], a = pc.apps.find(x => x.id === id); if (!a) return;
    pc.apps = pc.apps.filter(x => x !== a);
    if (a.startupId) pc.startup = pc.startup.filter(s => s.id !== a.startupId);
    if (a.procExe) pc.procs = pc.procs.filter(p => p.exe !== a.procExe);
    if (a.svcId && pc.svcs) { const sv = pc.svcs.find(x => x.id === a.svcId); if (sv) { pc.svcs = pc.svcs.filter(x => x !== sv); stamp(w, `pc:${pcName}:svc:${lc(sv.id)}`, 'delete', by, sv.name); } }
    stamp(w, `pc:${pcName}:app:${id}`, 'uninstall', by, a.name);
  }
  function setRtp(w, pcName, on, by) { const d = w.pcs[pcName].defender; if (d.rtp === !!on) return; d.rtp = !!on; stamp(w, `pc:${pcName}:rtp`, on ? 'enable' : 'disable', by); }
  // A scan finds the threats that are on disk. Returns how many it found. The app animates the progress bar, then calls this.
  function scan(w, pcName, kind, by) {
    const pc = w.pcs[pcName], d = pc.defender;
    let found = 0;
    for (const t of d.threats) if (t.status === 'hidden' || t.status === 'found') { if (!t.needsFull || kind === 'Full scan') { t.status = 'found'; t.t = Date.now(); found++; } }
    d.lastScan = Date.now(); d.lastScanType = kind || 'Quick scan'; d.lastScanFiles = kind === 'Full scan' ? 412887 : 48211 + Math.floor(Math.random() * 900);
    stamp(w, `pc:${pcName}:scan`, 'scan', by, d.lastScanType);
    return found;
  }
  // act: 'quarantine' | 'remove' | 'allow'. Quarantine and remove also stop the threat's running process and startup entry.
  function threatAction(w, pcName, id, act, by) {
    const pc = w.pcs[pcName], t = pc.defender.threats.find(x => x.id === id); if (!t) return;
    t.status = act === 'quarantine' ? 'quarantined' : act === 'remove' ? 'removed' : 'allowed';
    t.acted = Date.now();
    if (act !== 'allow') {
      pc.procs = pc.procs.filter(p => !(p.bad && t.exe && p.exe.toLowerCase() === t.exe.toLowerCase()));
      for (const s of pc.startup) if (s.bad && t.exe && s.cmd.toLowerCase().includes(t.exe.toLowerCase())) s.broken = true; // the file is gone, so the entry does nothing
    }
    pc.defender.history.unshift({ id: t.id, name: t.name, alert: t.alert, status: act === 'allow' ? 'Allowed' : act === 'quarantine' ? 'Quarantined' : 'Removed', t: Date.now(), file: t.file });
    stamp(w, `pc:${pcName}:threat:${id}`, act, by, t.name);
  }
  function restoreThreat(w, pcName, id, by) { // "Restore" from quarantine (a bad idea, but possible)
    const pc = w.pcs[pcName], t = pc.defender.threats.find(x => x.id === id); if (!t || t.status !== 'quarantined') return;
    t.status = 'allowed'; stamp(w, `pc:${pcName}:threat:${id}`, 'restore', by, t.name);
  }
  function pcRead(w, pcName, what, by) { read(w, `pc:${pcName}:${what}`, by); }


  // ================================================================
  // SERVICES AND PRINTERS (the Services console, services.msc, and Settings > Printers & scanners). CompTIA A+ ground.
  // ================================================================
  // svc: { id (service name), name (display name), desc, status 'Running'|'Stopped', start, logon, path, pid, noStop (Windows won't let you), deps, spawns (an exe it keeps alive), bad }
  const SVC_START = ['Automatic', 'Automatic (Delayed Start)', 'Manual', 'Disabled'];
  const SVCHOST = k => `C:\\Windows\\system32\\svchost.exe -k ${k} -p`;
  const SVC_BASE = [
    ['AudioEndpointBuilder', 'Windows Audio Endpoint Builder', 'Manages audio devices for the Windows Audio service. If this service is stopped, audio devices and effects will not function properly.', 'Running', 'Automatic', 'Local System', SVCHOST('LocalSystemNetworkRestricted')],
    ['Audiosrv', 'Windows Audio', 'Manages audio for Windows-based programs. If this service is stopped, audio devices and effects will not function properly.', 'Running', 'Automatic', 'Local Service', SVCHOST('LocalServiceNetworkRestricted')],
    ['BFE', 'Base Filtering Engine', 'The Base Filtering Engine (BFE) is a service that manages firewall and Internet Protocol security (IPsec) policies. Stopping or disabling the BFE service will significantly reduce the security of the system.', 'Running', 'Automatic', 'Local Service', SVCHOST('LocalServiceNoNetworkFirewall'), { noStop: true }],
    ['BITS', 'Background Intelligent Transfer Service', 'Transfers files in the background using idle network bandwidth. Windows Update uses it to download updates.', 'Running', 'Automatic (Delayed Start)', 'Local System', SVCHOST('netsvcs')],
    ['CryptSvc', 'Cryptographic Services', 'Provides three management services: the Catalog Database Service, which confirms the signatures of Windows files; the Protected Root Service, which adds and removes trusted root certificates; and the Automatic Root Certificate Update Service.', 'Running', 'Automatic', 'Network Service', SVCHOST('NetworkService')],
    ['DcomLaunch', 'DCOM Server Process Launcher', 'The DCOMLAUNCH service launches COM and DCOM servers in response to object activation requests. If this service is stopped or disabled, programs using COM or DCOM will not function properly.', 'Running', 'Automatic', 'Local System', SVCHOST('DcomLaunch'), { noStop: true }],
    ['Dhcp', 'DHCP Client', 'Registers and updates IP addresses and DNS records for this computer. If this service is stopped, this computer will not receive dynamic IP addresses and DNS updates.', 'Running', 'Automatic', 'Local Service', SVCHOST('LocalServiceNetworkRestricted')],
    ['Dnscache', 'DNS Client', 'The DNS Client service (dnscache) caches Domain Name System (DNS) names and registers the full computer name for this computer.', 'Running', 'Automatic', 'Network Service', SVCHOST('NetworkService'), { noStop: true }],
    ['EventLog', 'Windows Event Log', 'This service manages events and event logs. It supports logging events, querying events, subscribing to events, archiving event logs, and managing event metadata. Stopping this service may compromise security and reliability of the system.', 'Running', 'Automatic', 'Local Service', SVCHOST('LocalServiceNetworkRestricted'), { noStop: true }],
    ['LanmanServer', 'Server', 'Supports file, print, and named-pipe sharing over the network for this computer.', 'Running', 'Automatic', 'Local System', SVCHOST('netsvcs')],
    ['LanmanWorkstation', 'Workstation', 'Creates and maintains client network connections to remote servers using the SMB protocol. If this service is stopped, these connections will be unavailable.', 'Running', 'Automatic', 'Network Service', SVCHOST('NetworkService')],
    ['mpssvc', 'Windows Defender Firewall', 'Windows Defender Firewall helps protect your computer by preventing unauthorized users from gaining access to your computer through the Internet or a network.', 'Running', 'Automatic', 'Local Service', SVCHOST('LocalServiceNoNetworkFirewall'), { noStop: true }],
    ['Netlogon', 'Netlogon', 'Maintains a secure channel between this computer and the domain controller for authenticating users and services.', 'Running', 'Automatic', 'Local System', 'C:\\Windows\\system32\\lsass.exe'],
    ['RemoteRegistry', 'Remote Registry', 'Enables remote users to modify registry settings on this computer. Disabled by default: keep it that way.', 'Stopped', 'Disabled', 'Local Service', SVCHOST('localService')],
    ['RpcSs', 'Remote Procedure Call (RPC)', 'The RPCSS service is the Service Control Manager for COM and DCOM servers. If this service is stopped or disabled, programs using COM or DCOM will not function properly.', 'Running', 'Automatic', 'Network Service', SVCHOST('rpcss'), { noStop: true }],
    ['Schedule', 'Task Scheduler', 'Enables a user to configure and schedule automated tasks on this computer.', 'Running', 'Automatic', 'Local System', SVCHOST('netsvcs'), { noStop: true }],
    ['SecurityHealthService', 'Windows Security Service', 'Windows Security Service handles unified device protection and health information.', 'Running', 'Manual', 'Local System', 'C:\\Windows\\system32\\SecurityHealthService.exe', { noStop: true }],
    ['Spooler', 'Print Spooler', 'This service spools print jobs and handles interaction with the printer. If you turn off this service, you won\'t be able to print or see your printers.', 'Running', 'Automatic', 'Local System', 'C:\\Windows\\System32\\spoolsv.exe'],
    ['TermService', 'Remote Desktop Services', 'Allows users to connect interactively to a remote computer. To prevent remote use of this computer, clear the checkboxes on the Remote tab of the System properties control panel item.', 'Stopped', 'Manual', 'Network Service', SVCHOST('termsvcs')],
    ['Themes', 'Themes', 'Provides user experience theme management.', 'Running', 'Automatic', 'Local System', SVCHOST('netsvcs')],
    ['UsoSvc', 'Update Orchestrator Service', 'Manages Windows Updates. If stopped, your devices will not be able to download and install the latest updates.', 'Running', 'Automatic (Delayed Start)', 'Local System', SVCHOST('netsvcs')],
    ['W32Time', 'Windows Time', 'Maintains date and time synchronization on all clients and servers in the network. Kerberos sign-ins fail if clocks drift more than 5 minutes apart.', 'Running', 'Manual', 'Local Service', SVCHOST('LocalService')],
    ['WinDefend', 'Microsoft Defender Antivirus Service', 'Helps protect users from malware and other potentially unwanted software.', 'Running', 'Automatic', 'Local System', '"C:\\ProgramData\\Microsoft\\Windows Defender\\platform\\4.18.24090.11-0\\MsMpEng.exe"', { noStop: true }],
    ['WinRM', 'Windows Remote Management (WS-Management)', 'Windows Remote Management (WinRM) service implements the WS-Management protocol for remote management.', 'Stopped', 'Manual', 'Network Service', SVCHOST('NetworkService')],
    ['WSearch', 'Windows Search', 'Provides content indexing, property caching, and search results for files, e-mail, and other content.', 'Running', 'Automatic (Delayed Start)', 'Local System', 'C:\\Windows\\system32\\SearchIndexer.exe /Embedding'],
    ['wuauserv', 'Windows Update', 'Enables the detection, download, and installation of updates for Windows and other programs. If this service is disabled, users of this computer will not be able to use Windows Update or its automatic updating feature.', 'Running', 'Manual', 'Local System', SVCHOST('netsvcs')],
  ];
  const SVC_DC = [
    ['ADWS', 'Active Directory Web Services', 'This service provides a Web Service interface to instances of the directory service (AD DS and AD LDS). PowerShell\'s Active Directory module talks to it.', 'Running', 'Automatic', 'Local System', 'C:\\Windows\\ADWS\\Microsoft.ActiveDirectory.WebServices.exe'],
    ['DFSR', 'DFS Replication', 'Replicates folders (like SYSVOL, where Group Policy lives) between domain controllers.', 'Running', 'Automatic', 'Local System', 'C:\\Windows\\system32\\DFSRs.exe'],
    ['DNS', 'DNS Server', 'Enables DNS clients to resolve DNS names by answering DNS queries and dynamic DNS update requests. Every PC in mochi.local uses it.', 'Running', 'Automatic', 'Local System', 'C:\\Windows\\system32\\dns.exe', { noStop: true }],
    ['IsmServ', 'Intersite Messaging', 'Enables messages to be exchanged between computers running Windows Server sites.', 'Running', 'Automatic', 'Local System', 'C:\\Windows\\System32\\ismserv.exe'],
    ['Kdc', 'Kerberos Key Distribution Center', 'On domain controllers, this service enables users to log on to the network using the Kerberos authentication protocol.', 'Running', 'Automatic', 'Local System', 'C:\\Windows\\System32\\lsass.exe', { noStop: true }],
    ['NTDS', 'Active Directory Domain Services', 'AD DS Domain Controller service. If this service is stopped, users will be unable to log on to the network.', 'Running', 'Automatic', 'Local System', 'C:\\Windows\\System32\\lsass.exe', { noStop: true }],
  ];
  const svcRow = (r, i) => Object.assign({ id: r[0], name: r[1], desc: r[2], status: r[3], start: r[4], logon: r[5], path: r[6], pid: r[3] === 'Running' ? 900 + ((i * 397) % 7000) : 0, deps: [] }, r[7] || {});
  const baseSvcs = name => SVC_BASE.concat(name === 'DC01' ? SVC_DC : []).map(svcRow).sort((a, b) => a.name.localeCompare(b.name));
  function basePrinters(name) {
    const pdf = { id: 'pdf', name: 'Microsoft Print to PDF', model: 'Microsoft Print To PDF', port: 'PORTPROMPT:', where: 'This PC', queue: [] };
    const office = { id: 'pr2', name: 'Office Printer (InkPaw OfficeJet 9000)', model: 'InkPaw OfficeJet 9000 PCL6', port: '10.0.0.60', where: 'Office, by Dumpling\'s desk', queue: [] };
    if (name === 'BAKERY-PC-01') return [{ id: 'pr1', name: 'Kitchen Order Printer', model: 'Epson TM-m30III Receipt', port: 'USB001', where: 'Kitchen counter (USB cable)', def: true, queue: [] }, office, pdf];
    if (name === 'DC01') return [pdf];
    return [Object.assign({ def: true }, office), pdf];
  }
  function pcExtras(pc) { if (!pc.svcs) pc.svcs = baseSvcs(pc.name); if (!pc.printers) pc.printers = basePrinters(pc.name); if (!pc.printed) pc.printed = []; return pc; }
  const svcsOf = pc => pcExtras(pc).svcs;
  const printersOf = pc => pcExtras(pc).printers;
  const svcBy = (pc, id) => svcsOf(pc).find(x => lc(x.id) === lc(id) || lc(x.name) === lc(id)) || null;
  const spoolerOn = pc => { const s = svcBy(pc, 'Spooler'); return !!s && s.status === 'Running'; };
  // The spooler works through each queue: jobs print in order until it meets a stuck job. Jobs being deleted vanish when the spooler (re)starts.
  function spool(pc, restarted) {
    if (!spoolerOn(pc)) return;
    for (const pr of printersOf(pc)) {
      if (restarted) pr.queue = pr.queue.filter(j => j.status !== 'Deleting');
      while (pr.queue.length && !pr.queue[0].stuck && pr.queue[0].status !== 'Deleting' && pr.queue[0].status !== 'Paused') { const j = pr.queue.shift(); pc.printed.push({ doc: j.doc, printer: pr.name, at: Date.now() }); }
      for (const j of pr.queue) if (!j.stuck && j.status !== 'Paused' && j.status !== 'Deleting') j.status = '';
    }
  }
  const svcStamp = (w, pcName, s, op, by, d) => stamp(w, `pc:${pcName}:svc:${lc(s.id)}`, op, by, d || s.name);
  function svcAfterStart(w, pc, s, restarted) {
    s.pid = 900 + Math.floor(Math.random() * 7000);
    if (s.spawns && !pc.procs.some(p => lc(p.exe) === lc(s.spawns.exe))) pc.procs.push(Object.assign({}, s.spawns, { pid: 9000 + Math.floor(Math.random() * 900) }));
    if (lc(s.id) === 'spooler') spool(pc, restarted);
  }
  // Returns { ok } or { err, code, msg } the way the Services console reports it.
  function svcStart(w, pcName, id, by) {
    const pc = w.pcs[pcName], s = pc && svcBy(pc, id); if (!s) return { err: true, code: 1060, msg: 'The specified service does not exist as an installed service.' };
    if (s.status === 'Running') return { ok: true, already: true };
    if (s.start === 'Disabled') return { err: true, code: 1058, msg: 'The service cannot be started, either because it is disabled or because it has no enabled devices associated with it.' };
    s.status = 'Running'; svcAfterStart(w, pc, s, true);
    svcStamp(w, pcName, s, 'start', by);
    return { ok: true };
  }
  function svcStop(w, pcName, id, by) {
    const pc = w.pcs[pcName], s = pc && svcBy(pc, id); if (!s) return { err: true, code: 1060, msg: 'The specified service does not exist as an installed service.' };
    if (s.status !== 'Running') return { ok: true, already: true };
    if (s.noStop) return { err: true, code: 5, msg: 'Access is denied.' };
    s.status = 'Stopped'; s.pid = 0;
    if (s.spawns) pc.procs = pc.procs.filter(p => lc(p.exe) !== lc(s.spawns.exe));
    svcStamp(w, pcName, s, 'stop', by);
    return { ok: true };
  }
  function svcRestart(w, pcName, id, by) {
    const pc = w.pcs[pcName], s = pc && svcBy(pc, id); if (!s) return { err: true, code: 1060, msg: 'The specified service does not exist as an installed service.' };
    if (s.noStop) return { err: true, code: 5, msg: 'Access is denied.' };
    if (s.start === 'Disabled') return { err: true, code: 1058, msg: 'The service cannot be started, either because it is disabled or because it has no enabled devices associated with it.' };
    s.status = 'Running'; svcAfterStart(w, pc, s, true);
    svcStamp(w, pcName, s, 'restart', by);
    return { ok: true };
  }
  function svcSetStart(w, pcName, id, start, by) {
    const pc = w.pcs[pcName], s = pc && svcBy(pc, id); if (!s || !SVC_START.includes(start) || s.start === start) return false;
    s.start = start; svcStamp(w, pcName, s, 'set', by, `${s.name}: startup type ${start}`);
    return true;
  }
  // Print queue. Cancelling a stuck job only marks it "Deleting": it sits there until the Print Spooler restarts.
  const printerBy = (pc, id) => printersOf(pc).find(x => x.id === id) || null;
  function jobCancel(w, pcName, prId, jobId, by) {
    const pc = w.pcs[pcName], pr = pc && printerBy(pc, prId), j = pr && pr.queue.find(x => x.id === jobId); if (!j || j.status === 'Deleting') return;
    if (j.stuck || !spoolerOn(pc)) j.status = 'Deleting';
    else pr.queue = pr.queue.filter(x => x !== j);
    stamp(w, `pc:${pcName}:printjob:${jobId}`, 'cancel', by, j.doc);
    spool(pc);
  }
  function jobPause(w, pcName, prId, jobId, on, by) {
    const pc = w.pcs[pcName], pr = pc && printerBy(pc, prId), j = pr && pr.queue.find(x => x.id === jobId); if (!j || j.status === 'Deleting' || j.stuck) return;
    j.status = on ? 'Paused' : ''; stamp(w, `pc:${pcName}:printjob:${jobId}`, on ? 'pause' : 'resume', by, j.doc);
    spool(pc);
  }

  // ================================================================
  // GROUP POLICY
  // ================================================================
  // Settings each GPO can hold. kind 'sec' = Security Settings (value or undefined = Not Defined), 'adm' = Administrative Templates ({state:'Enabled'|'Disabled', opts}).
  const CC = 'Computer Configuration', UC = 'User Configuration', POL = 'Policies';
  const SECSET = [CC, POL, 'Windows Settings', 'Security Settings'];
  const ADM = [CC, POL, 'Administrative Templates'];
  const UADM = [UC, POL, 'Administrative Templates'];
  const GP = [
    { key: 'PasswordHistorySize', name: 'Enforce password history', kind: 'sec', path: SECSET.concat('Account Policies', 'Password Policy'), unit: 'passwords remembered', min: 0, max: 24,
      explain: 'How many old passwords AD remembers, so people can\'t keep reusing the same few. 24 is the usual choice.' },
    { key: 'MaximumPasswordAge', name: 'Maximum password age', kind: 'sec', path: SECSET.concat('Account Policies', 'Password Policy'), unit: 'days', min: 0, max: 999,
      explain: 'How long a password can be used before AD makes the person change it. 0 means passwords never expire. Many companies now pick long passphrases instead of frequent changes.' },
    { key: 'MinimumPasswordAge', name: 'Minimum password age', kind: 'sec', path: SECSET.concat('Account Policies', 'Password Policy'), unit: 'days', min: 0, max: 998,
      explain: 'How long someone has to keep a new password before changing it again. Stops people from cycling through history to get their old favorite back.' },
    { key: 'MinimumPasswordLength', name: 'Minimum password length', kind: 'sec', path: SECSET.concat('Account Policies', 'Password Policy'), unit: 'characters', min: 0, max: 14,
      explain: 'The fewest characters a password can have. Longer passwords are much harder to guess or crack. Security guides recommend 14.\n\nImportant: password settings for domain accounts only work from a GPO linked to the domain itself (like the Default Domain Policy). Linked to an OU, they do nothing for domain accounts.' },
    { key: 'PasswordComplexity', name: 'Password must meet complexity requirements', kind: 'sec', path: SECSET.concat('Account Policies', 'Password Policy'), vtype: 'bool',
      explain: 'When this is Enabled, passwords need 3 of these 4: UPPERCASE, lowercase, numbers, symbols, and can\'t contain the person\'s logon name.' },
    { key: 'ClearTextPassword', name: 'Store passwords using reversible encryption', kind: 'sec', path: SECSET.concat('Account Policies', 'Password Policy'), vtype: 'bool',
      explain: 'Stores passwords in a way that can be turned back into plain text. Almost never a good idea. Keep it Disabled.' },
    { key: 'LockoutDuration', name: 'Account lockout duration', kind: 'sec', path: SECSET.concat('Account Policies', 'Account Lockout Policy'), unit: 'minutes', min: 0, max: 99999,
      explain: 'How long a locked-out account stays locked before it unlocks by itself. 0 means it stays locked until an admin unlocks it.' },
    { key: 'LockoutBadCount', name: 'Account lockout threshold', kind: 'sec', path: SECSET.concat('Account Policies', 'Account Lockout Policy'), unit: 'invalid logon attempts', min: 0, max: 999,
      explain: 'How many wrong passwords in a row lock an account. 0 means accounts never lock (attackers can guess forever!).' },
    { key: 'ResetLockoutCount', name: 'Reset account lockout counter after', kind: 'sec', path: SECSET.concat('Account Policies', 'Account Lockout Policy'), unit: 'minutes', min: 1, max: 99999,
      explain: 'How long after a wrong password the "wrong tries" counter goes back to 0.' },
    { key: 'InactivityLimit', name: 'Interactive logon: Machine inactivity limit', kind: 'sec', path: SECSET.concat('Local Policies', 'Security Options'), unit: 'seconds', min: 0, max: 599940,
      explain: 'Windows notices when nobody has touched the keyboard or mouse. After this many seconds it locks the screen, so nobody can use a computer someone walked away from. 900 seconds (15 minutes) or less is the usual rule; 300 (5 minutes) is stricter.' },
    { key: 'DontDisplayLastUserName', name: 'Interactive logon: Don\'t display last signed-in', kind: 'sec', path: SECSET.concat('Local Policies', 'Security Options'), vtype: 'bool',
      explain: 'Hides the name of the last person who signed in on the sign-in screen, so attackers learn one less thing.' },
    { key: 'LegalNoticeCaption', name: 'Interactive logon: Message title for users attempting to log on', kind: 'sec', path: SECSET.concat('Local Policies', 'Security Options'), vtype: 'text',
      explain: 'A title for a message people see before they sign in. Often used for a "this computer belongs to..." notice.' },
    { key: 'GuestAccount', name: 'Accounts: Guest account status', kind: 'sec', path: SECSET.concat('Local Policies', 'Security Options'), vtype: 'bool',
      explain: 'Turns the built-in Guest account on or off. It should be Disabled.' },
    { key: 'DenyAllRemovable', name: 'All Removable Storage classes: Deny all access', kind: 'adm', path: ADM.concat('System', 'Removable Storage Access'),
      explain: 'This policy setting lets you block access to every kind of removable storage: USB sticks, external drives, SD cards, phones in storage mode.\n\nIf you enable this policy setting, nobody can read or write removable storage on the computers it applies to.\n\nIf you disable or do not configure this policy setting, removable storage works normally.', reg: 'HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices!Deny_All' },
    { key: 'RemovableDisksDenyWrite', name: 'Removable Disks: Deny write access', kind: 'adm', path: ADM.concat('System', 'Removable Storage Access'),
      explain: 'Blocks copying files TO USB sticks and external drives (people can still read them). Handy to stop data leaving the building.', reg: 'HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices\\{53f5630d-b6bf-11d0-94f2-00a0c91efb8b}!Deny_Write' },
    { key: 'RemovableDisksDenyRead', name: 'Removable Disks: Deny read access', kind: 'adm', path: ADM.concat('System', 'Removable Storage Access'),
      explain: 'Blocks reading from USB sticks and external drives.', reg: 'HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices\\{53f5630d-b6bf-11d0-94f2-00a0c91efb8b}!Deny_Read' },
    { key: 'CDDenyRead', name: 'CD and DVD: Deny read access', kind: 'adm', path: ADM.concat('System', 'Removable Storage Access'), explain: 'Blocks reading CDs and DVDs.' },
    { key: 'NoAutorun', name: 'Turn off Autoplay', kind: 'adm', path: ADM.concat('Windows Components', 'AutoPlay Policies'), opts: [{ k: 'drives', label: 'Turn off Autoplay on:', choices: ['CD-ROM and removable media drives', 'All drives'], def: 'All drives' }],
      explain: 'Stops Windows from automatically opening or running things when you plug in a USB stick or put in a disc. A classic way malware used to spread!' },
    { key: 'DisableAntiSpyware', name: 'Turn off Microsoft Defender Antivirus', kind: 'adm', path: ADM.concat('Windows Components', 'Microsoft Defender Antivirus'),
      explain: 'If you enable this policy setting, Microsoft Defender Antivirus does not run and will not scan computers for malware.\n\nAttackers love to turn this on. It should almost always be Not Configured.' },
    { key: 'DisableRealtimeMonitoring', name: 'Turn off real-time protection', kind: 'adm', path: ADM.concat('Windows Components', 'Microsoft Defender Antivirus', 'Real-time Protection'),
      explain: 'If you enable this policy setting, real-time protection is turned off and Defender only finds malware during scans. Keep it Not Configured or Disabled.' },
    { key: 'AllowRDP', name: 'Allow users to connect remotely by using Remote Desktop Services', kind: 'adm', path: ADM.concat('Windows Components', 'Remote Desktop Services', 'Remote Desktop Session Host', 'Connections'),
      explain: 'This policy setting allows you to configure remote access to computers by using Remote Desktop Services.\n\nIf you enable this policy setting, users who are members of the Remote Desktop Users group on the target computer can connect remotely to the target computer by using Remote Desktop Services.\n\nIf you disable this policy setting, users cannot connect remotely to the target computer by using Remote Desktop Services. The target computer will maintain any current connections, but will not accept any new incoming connections.\n\nKiwi: laptops almost never need Remote Desktop switched on. An open RDP port is a favorite door for attackers. Disable it here and IT can still help with Quick Assist.',
      reg: 'HKLM\\Software\\Policies\\Microsoft\\Windows NT\\Terminal Services!fDenyTSConnections' },
    { key: 'NoLockScreenCamera', name: 'Prevent enabling lock screen camera', kind: 'adm', path: ADM.concat('Control Panel', 'Personalization'), explain: 'Turns off the camera button on the lock screen.' },
    { key: 'ForceScreenSaver', name: 'Enable screen saver', kind: 'adm', path: UADM.concat('Control Panel', 'Personalization'), explain: 'Turns the screen saver on for the people this policy applies to.' },
    { key: 'ScreenSaverIsSecure', name: 'Password protect the screen saver', kind: 'adm', path: UADM.concat('Control Panel', 'Personalization'), explain: 'People must sign in again when the screen saver ends.' },
    { key: 'ScreenSaveTimeOut', name: 'Screen saver timeout', kind: 'adm', path: UADM.concat('Control Panel', 'Personalization'), opts: [{ k: 'seconds', label: 'Number of seconds to wait to enable the screen saver', type: 'number', def: 900, min: 1, max: 599940 }],
      explain: 'How many seconds of not touching anything before the screen saver starts.' },
    { key: 'DisableCMD', name: 'Prevent access to the command prompt', kind: 'adm', path: UADM.concat('System'), explain: 'Stops people from running cmd.exe.' },
    { key: 'DisableTaskMgr', name: 'Remove Task Manager', kind: 'adm', path: UADM.concat('System', 'Ctrl+Alt+Del Options'), explain: 'Stops people from opening Task Manager.' },
  ];
  // folders that show in the editor tree even though they have no settings here (so it looks like the real thing)
  const GP_FOLDERS = [
    [CC, POL, 'Software Settings'], [CC, POL, 'Windows Settings', 'Name Resolution Policy'], [CC, POL, 'Windows Settings', 'Scripts (Startup/Shutdown)'],
    [CC, POL, 'Windows Settings', 'Deployed Printers'], SECSET.concat('Account Policies', 'Kerberos Policy'), SECSET.concat('Local Policies', 'Audit Policy'),
    SECSET.concat('Local Policies', 'User Rights Assignment'), SECSET.concat('Event Log'), SECSET.concat('Restricted Groups'), SECSET.concat('System Services'),
    SECSET.concat('Registry'), SECSET.concat('File System'), SECSET.concat('Windows Defender Firewall with Advanced Security'), SECSET.concat('Public Key Policies'),
    SECSET.concat('Software Restriction Policies'), SECSET.concat('Advanced Audit Policy Configuration'),
    ADM.concat('Network'), ADM.concat('Printers'), ADM.concat('Server'), ADM.concat('Start Menu and Taskbar'), ADM.concat('System', 'Logon'), ADM.concat('System', 'Power Management'),
    ADM.concat('Windows Components', 'BitLocker Drive Encryption'), ADM.concat('Windows Components', 'Windows Update'), ADM.concat('All Settings'),
    [CC, 'Preferences', 'Windows Settings'], [CC, 'Preferences', 'Control Panel Settings'],
    [UC, POL, 'Software Settings'], [UC, POL, 'Windows Settings'], UADM.concat('Desktop'), UADM.concat('Network'), UADM.concat('Start Menu and Taskbar'), UADM.concat('Windows Components'), UADM.concat('All Settings'),
    [UC, 'Preferences', 'Windows Settings'], [UC, 'Preferences', 'Control Panel Settings'],
  ];
  const gpDef = key => GP.find(g => g.key === key) || null;
  const DDP_ID = '{31B2F340-016D-11D2-945F-00C04FB984F9}', DDCP_ID = '{6AC1786C-016F-11D2-945F-00C04FB984F9}';
  function newGuid(r) { r = r || Math.random; return `{${hex(8, r)}-${hex(4, r)}-${hex(4, r)}-${hex(4, r)}-${hex(12, r)}}`; }
  function gpoSeed(w, r, now) {
    w.gpo = {
      gpos: [
        { id: DDP_ID, name: 'Default Domain Policy', status: 'All settings enabled', created: now - 900 * DAY, modified: now - 300 * DAY, owner: 'Domain Admins (MOCHI\\Domain Admins)', ver: 3,
          settings: { PasswordHistorySize: 24, MaximumPasswordAge: 180, MinimumPasswordAge: 1, MinimumPasswordLength: 8, PasswordComplexity: true, ClearTextPassword: false, LockoutDuration: 30, LockoutBadCount: 5, ResetLockoutCount: 30 } },
        { id: DDCP_ID, name: 'Default Domain Controllers Policy', status: 'All settings enabled', created: now - 900 * DAY, modified: now - 900 * DAY, owner: 'Domain Admins (MOCHI\\Domain Admins)', ver: 1, settings: {} },
        { id: newGuid(r), name: 'Laptop Settings', status: 'All settings enabled', created: now - 200 * DAY, modified: now - 60 * DAY, owner: 'Domain Admins (MOCHI\\Domain Admins)', ver: 4,
          settings: { NoAutorun: { state: 'Enabled', opts: { drives: 'All drives' } }, NoLockScreenCamera: { state: 'Enabled' } } },
        { id: newGuid(r), name: 'Kitchen Display Kiosk', status: 'All settings enabled', created: now - 150 * DAY, modified: now - 150 * DAY, owner: 'Domain Admins (MOCHI\\Domain Admins)', ver: 2,
          settings: { DisableCMD: { state: 'Enabled' }, DisableTaskMgr: { state: 'Disabled' } } },
      ],
      links: [], // { gpo, dn, enabled, enforced, order }
    };
    const g = w.gpo.gpos;
    w.gpo.links.push({ gpo: DDP_ID, dn: A.ROOT, enabled: true, enforced: false, order: 1 });
    w.gpo.links.push({ gpo: DDCP_ID, dn: A.OU.dcs, enabled: true, enforced: false, order: 1 });
    w.gpo.links.push({ gpo: g[2].id, dn: A.OU.laptops, enabled: true, enforced: false, order: 1 });
    w.gpo.links.push({ gpo: g[3].id, dn: A.OU.desktops, enabled: true, enforced: false, order: 1 });
    w.gpo.blocked = []; // OUs with "Block Inheritance"
  }
  const gpo = (w, idOrName) => w.gpo.gpos.find(x => x.id === idOrName || lc(x.name) === lc(idOrName)) || null;
  const linksAt = (w, dn) => w.gpo.links.filter(l => A.normDN(l.dn) === A.normDN(dn)).sort((a, b) => a.order - b.order);
  const linksOf = (w, id) => w.gpo.links.filter(l => l.gpo === id);
  function gpoCreate(w, name, by) {
    name = String(name || '').trim();
    if (!name) throw new Error('Type a name for the GPO.');
    if (gpo(w, name)) throw new Error(`A GPO named "${name}" already exists in this domain.`);
    const x = { id: newGuid(), name, status: 'All settings enabled', created: Date.now(), modified: Date.now(), owner: 'Domain Admins (MOCHI\\Domain Admins)', ver: 0, settings: {} };
    w.gpo.gpos.push(x); stamp(w, 'gpo:' + x.id, 'create', by, name);
    return x;
  }
  function gpoDelete(w, x, by) { if (x.id === DDP_ID || x.id === DDCP_ID) throw new Error('The default policies can\'t be deleted here.'); w.gpo.gpos = w.gpo.gpos.filter(g => g !== x); w.gpo.links = w.gpo.links.filter(l => l.gpo !== x.id); stamp(w, 'gpo:' + x.id, 'delete', by, x.name); }
  function gpoRename(w, x, name, by) {
    name = String(name || '').trim(); if (!name || x.name === name) return;
    const other = gpo(w, name); if (other && other !== x) throw new Error(`A GPO named "${name}" already exists in this domain.`);
    x.name = name; x.modified = Date.now(); stamp(w, 'gpo:' + x.id, 'rename', by, name); }
  function gpoSetStatus(w, x, status, by) { if (x.status === status) return; x.status = status; x.modified = Date.now(); stamp(w, 'gpo:' + x.id, 'set', by, 'status'); }
  function link(w, x, dn, by) {
    if (linksAt(w, dn).some(l => l.gpo === x.id)) throw new Error('This GPO is already linked here.');
    w.gpo.links.push({ gpo: x.id, dn, enabled: true, enforced: false, order: linksAt(w, dn).length + 1 });
    stamp(w, 'gpo:' + x.id, 'link', by, dn);
  }
  function unlink(w, x, dn, by) {
    const before = w.gpo.links.length;
    w.gpo.links = w.gpo.links.filter(l => !(l.gpo === x.id && A.normDN(l.dn) === A.normDN(dn)));
    linksAt(w, dn).forEach((l, i) => l.order = i + 1);
    if (w.gpo.links.length !== before) stamp(w, 'gpo:' + x.id, 'unlink', by, dn);
  }
  function setBlocked(w, dn, on, by) {
    const has = (w.gpo.blocked || []).some(b => A.normDN(b) === A.normDN(dn));
    if (has === !!on) return;
    w.gpo.blocked = on ? (w.gpo.blocked || []).concat(dn) : w.gpo.blocked.filter(b => A.normDN(b) !== A.normDN(dn));
    stamp(w, 'gpinherit:' + A.normDN(dn), on ? 'block' : 'unblock', by);
  }
  const isBlockedOU = (w, dn) => (w.gpo.blocked || []).some(b => A.normDN(b) === A.normDN(dn));
  function linkSet(w, l, attrs, by) { const ch = Object.keys(attrs).filter(k => l[k] !== attrs[k]); if (!ch.length) return; Object.assign(l, attrs); stamp(w, 'gpo:' + l.gpo, 'link', by, ch.join(',')); }
  // value: for 'sec' a number/bool/string, or undefined to make it Not Defined. For 'adm' {state:'Enabled'|'Disabled', opts} or undefined for Not Configured.
  function gpSet(w, x, key, value, by) {
    const before = JSON.stringify(x.settings[key]);
    if (value === undefined || value === null) delete x.settings[key]; else x.settings[key] = value;
    if (JSON.stringify(x.settings[key]) === before) return;
    x.ver++; x.modified = Date.now();
    stamp(w, 'gpo:' + x.id, 'setting', by, key);
  }
  // What a computer or user in OU `dn` actually gets. Domain first, then each OU on the way down; closer links win,
  // link order 1 beats 2 at the same level, and an Enforced link beats everything below it.
  function effective(w, dn) {
    const chain = [];
    const parts = A.normDN(dn).split(',');
    const rootParts = A.normDN(A.ROOT).split(',').length;
    for (let i = parts.length - rootParts; i >= 0; i--) chain.push(parts.slice(i).join(','));
    const res = {}, enforced = {};
    let blockedFrom = -1;
    chain.forEach((c, i) => { if ((w.gpo.blocked || []).some(b => A.normDN(b) === c)) blockedFrom = i; });
    chain.forEach((c, i) => {
      const ls = w.gpo.links.filter(l => A.normDN(l.dn) === c && l.enabled).sort((a, b) => b.order - a.order);
      for (const l of ls) {
        const x = gpo(w, l.gpo); if (!x || x.status === 'All settings disabled') continue;
        if (i < blockedFrom && !l.enforced) continue;
        const compOff = x.status === 'Computer configuration settings disabled', userOff = x.status === 'User configuration settings disabled';
        for (const k of Object.keys(x.settings)) {
          const def = gpDef(k); const isUser = def && def.path[0] === UC;
          if ((isUser && userOff) || (!isUser && compOff)) continue;
          if (enforced[k] !== undefined && enforced[k] < i) continue; // something above is enforced
          res[k] = { value: x.settings[k], gpo: x.name, id: x.id, dn: l.dn };
          if (l.enforced && enforced[k] === undefined) enforced[k] = i;
        }
      }
    });
    return res;
  }
  // The domain password policy only comes from GPOs linked at the domain root.
  function domainPolicy(w) {
    const res = {};
    const ls = w.gpo.links.filter(l => A.normDN(l.dn) === A.normDN(A.ROOT) && l.enabled).sort((a, b) => b.order - a.order);
    for (const l of ls) { const x = gpo(w, l.gpo); if (!x || x.status === 'All settings disabled' || x.status === 'Computer configuration settings disabled') continue; for (const k of Object.keys(x.settings)) { const d = gpDef(k); if (d && d.path[4] === 'Account Policies') res[k] = x.settings[k]; } }
    return res;
  }
  function minPwLen(w) { const p = w && w.gpo ? domainPolicy(w) : {}; return typeof p.MinimumPasswordLength === 'number' ? p.MinimumPasswordLength : 8; }
  function lockoutThreshold(w) { const p = w && w.gpo ? domainPolicy(w) : {}; return typeof p.LockoutBadCount === 'number' ? p.LockoutBadCount : 5; }

  // ================================================================
  // FILE SHARES ON DC01 (File Explorer, Previous Versions)
  // ================================================================
  // folder: { path, files:[{name, size (KB), t}], snaps:[{t, files:[...]}] }
  function filesSeed(w, now) {
    const f = (name, size, ago) => ({ name, size, t: now - ago * DAY });
    const recipes = [f('Secret Mochi Recipe.docx', 38, 40), f('Strawberry Daifuku.docx', 24, 12), f('Matcha Roll Cake.docx', 31, 20), f('Honey Toast.docx', 19, 33),
      f('Three-Color Dango.docx', 22, 51), f('Cinnamon Rolls (Biscuit\'s way).docx', 27, 8), f('Croissants - Bun\'s method.pdf', 412, 64), f('Allergy Chart 2026.xlsx', 56, 5),
      f('Winter Menu.pptx', 2210, 3), f('Shopping list.txt', 1, 1)];
    const office = [f('Payroll 2026.xlsx', 88, 2), f('Staff Handbook.pdf', 1204, 120), f('Shift Schedule December.xlsx', 41, 1), f('Supplier Contacts.xlsx', 23, 44)];
    const photos = [f('cupcake_01.jpg', 2311, 4), f('cupcake_02.jpg', 2284, 4), f('daifuku_hero.jpg', 3105, 6), f('menu_board_draft.png', 1876, 2)];
    const snap = (files, daysAgo) => ({ t: now - daysAgo * DAY + 22 * HOUR - (now % DAY), files: JSON.parse(JSON.stringify(files)) });
    w.files = {
      'D:\\Shares\\Recipes': { files: recipes, snaps: [snap(recipes, 1), snap(recipes, 2), snap(recipes, 3)] },
      'D:\\Shares\\Office': { files: office, snaps: [snap(office, 1), snap(office, 2)] },
      'D:\\Shares\\Photos': { files: photos, snaps: [snap(photos, 1)] },
    };
    w.recycle = [];
  }
  function fileDelete(w, folder, name, by) {
    const F = w.files[folder]; if (!F) return;
    const x = F.files.find(f => f.name === name); if (!x) return;
    F.files = F.files.filter(f => f !== x); w.recycle.push({ folder, file: x, t: Date.now() });
    stamp(w, 'file:' + folder, 'delete', by, name);
  }
  // Restore a folder from a snapshot, like Previous Versions > Restore: files from the snapshot overwrite the ones with the same name.
  // Files that aren't in the snapshot (like ransomware leftovers) stay until someone deletes them, just like the real thing.
  function restoreSnap(w, folder, snapT, by) {
    const F = w.files[folder]; const s = F && F.snaps.find(x => x.t === snapT); if (!s) return;
    for (const sf of s.files) { F.files = F.files.filter(f => f.name !== sf.name); F.files.push(JSON.parse(JSON.stringify(sf))); }
    stamp(w, 'file:' + folder, 'restore', by, new Date(snapT).toISOString());
  }

  // ================================================================
  // SCENARIOS (tickets call these from setup() and after())
  // ================================================================
  const SC = {};
  // --- Chapter 5: a crypto-miner on the kitchen PC ---
  SC.minerOn = (w) => {
    const pc = w.pcs['BAKERY-PC-01'];
    const proc = { pid: 7316, name: 'svch0st.exe', exe: 'svch0st.exe', group: 'bg', cpu: 91.4, mem: 1184, disk: 0.1, net: 0.3, user: 'bhoneypaw', publisher: '', path: 'C:\\Users\\bhoneypaw\\AppData\\Roaming\\svch0st.exe',
      desc: 'svch0st.exe', status: '', crit: false, bad: true };
    if (!pc.procs.some(p => p.bad)) pc.procs.splice(6, 0, proc);
    if (!pc.startup.some(s => s.id === 'stx')) pc.startup.push({ id: 'stx', name: 'Windows Update Helper', publisher: '', enabled: true, impact: 'Not measured', cmd: '"C:\\Users\\bhoneypaw\\AppData\\Roaming\\svch0st.exe" -o stratum+tcp://192.0.2.88:3333 --background', bad: true, proc });
    if (!pc.defender.threats.some(t => t.id === 'th1')) pc.defender.threats.push({ id: 'th1', name: 'Trojan:Win32/CoinMiner!MTB', alert: 'Severe', category: 'Trojan', file: 'C:\\Users\\bhoneypaw\\AppData\\Roaming\\svch0st.exe', exe: 'svch0st.exe', status: 'hidden', t: 0,
      details: 'This program is dangerous and uses your PC to make money for someone else (crypto-mining). It slows everything down.', recommended: 'quarantine' });
    pc.defender.lastScan = Date.now() - 9 * DAY;
  };
  SC.minerOff = (w) => {
    const pc = w.pcs['BAKERY-PC-01'];
    pc.procs = pc.procs.filter(p => !p.bad);
    pc.startup = pc.startup.filter(s => s.id !== 'stx');
    for (const t of pc.defender.threats) if (t.id === 'th1') t.status = 'quarantined';
  };
  // --- Chapter 5: Sprout's "free fonts" ---
  SC.fontzOn = (w) => {
    const pc = w.pcs['OFFICE-PC-02'];
    pc.defender.rtp = false;
    if (!pc.apps.some(a => a.id === 'ax')) pc.apps.push({ id: 'ax', name: 'FreeFontz Pro 4.2', publisher: 'FontzFree Ltd', version: '4.2.0.11', size: '48.2 MB', installed: (d => `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`)(new Date()), bad: true, startupId: 'sty', procExe: 'FontzPro.exe' });
    if (!pc.startup.some(s => s.id === 'sty')) pc.startup.push({ id: 'sty', name: 'FreeFontz Updater', publisher: 'FontzFree Ltd', enabled: true, impact: 'High', cmd: '"C:\\Program Files\\FreeFontz\\FontzPro.exe" /tray', bad: true });
    if (!pc.procs.some(p => p.exe === 'FontzPro.exe')) pc.procs.splice(3, 0, { pid: 5120, name: 'FreeFontz Pro', exe: 'FontzPro.exe', group: 'app', cpu: 6.2, mem: 214, disk: 0.4, net: 1.8, user: 'snibbles', publisher: 'FontzFree Ltd', path: 'C:\\Program Files\\FreeFontz\\FontzPro.exe', desc: 'FreeFontz Pro', status: '', crit: false, bad: true });
    if (!pc.procs.some(p => p.exe === 'popupz.exe')) pc.procs.splice(8, 0, { pid: 6644, name: 'popupz.exe', exe: 'popupz.exe', group: 'bg', cpu: 3.1, mem: 88, disk: 0, net: 0.6, user: 'snibbles', publisher: '', path: 'C:\\Users\\snibbles\\AppData\\Local\\FontzHelper\\popupz.exe', desc: 'popupz.exe', status: '', crit: false, bad: true });
    if (!pc.defender.threats.some(t => t.id === 'th2')) pc.defender.threats.push({ id: 'th2', name: 'Adware:Win32/FontzPopup', alert: 'Medium', category: 'Adware', file: 'C:\\Users\\snibbles\\AppData\\Local\\FontzHelper\\popupz.exe', exe: 'popupz.exe', status: 'hidden', t: 0,
      details: 'This program shows pop-up ads and was installed together with another program without asking clearly.', recommended: 'remove' });
  };
  SC.fontzOff = (w) => {
    const pc = w.pcs['OFFICE-PC-02'];
    pc.defender.rtp = true;
    pc.apps = pc.apps.filter(a => a.id !== 'ax'); pc.startup = pc.startup.filter(s => s.id !== 'sty'); pc.procs = pc.procs.filter(p => !p.bad);
    for (const t of pc.defender.threats) if (t.id === 'th2') t.status = 'removed';
  };

  // --- A+ side job: the kitchen order printer is jammed by one huge stuck job, and the spooler won't start by itself ---
  SC.printJam = (w) => {
    const pc = pcExtras(w.pcs['BAKERY-PC-01']), pr = printerBy(pc, 'pr1'), now = Date.now();
    const job = (id, doc, pages, size, ago, o) => Object.assign({ id, doc, owner: 'bhoneypaw', pages, size, t: now - ago * MIN, status: '' }, o || {});
    pr.queue = [
      job('j1', 'Winter specials poster.pdf', 400, '182 MB', 47, { stuck: true, status: 'Error - Printing', printedPages: 0 }),
      job('j2', 'Order #1182 (table 4)', 1, '14.2 KB', 31),
      job('j3', 'Order #1183 (pickup: Hazel)', 1, '12.8 KB', 18),
      job('j4', 'Order #1184 (delivery: Noodle)', 1, '15.1 KB', 6),
    ];
    const sp = svcBy(pc, 'Spooler'); sp.start = 'Manual'; sp.status = 'Running';
  };
  // --- A+ side job: "DriverBoost Pro" (a potentially unwanted program) on Sprout's PC ---
  SC.driverBoost = (w) => {
    const pc = pcExtras(w.pcs['OFFICE-PC-02']), day = (d => `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`)(new Date(Date.now() - 2 * DAY));
    const proc = { pid: 6212, name: 'DriverBoost Pro', exe: 'DBoost.exe', group: 'app', cpu: 38.6, mem: 612, disk: 4.1, net: 2.2, user: 'snibbles', publisher: 'Boostly Software Ltd', path: 'C:\\Program Files\\Boostly\\DriverBoost\\DBoost.exe', desc: 'DriverBoost Pro', status: '', crit: false, bad: true };
    if (!pc.procs.some(p => p.exe === 'DBoost.exe')) pc.procs.splice(2, 0, proc);
    if (!pc.apps.some(a => a.id === 'adb')) pc.apps.push({ id: 'adb', name: 'DriverBoost Pro 7', publisher: 'Boostly Software Ltd', version: '7.3.0.218', size: '96.4 MB', installed: day, bad: true, svcId: 'DBoostSvc', procExe: 'DBoost.exe', startupId: 'stdb' });
    if (!pc.startup.some(s => s.id === 'stdb')) pc.startup.push({ id: 'stdb', name: 'DriverBoost Pro', publisher: 'Boostly Software Ltd', enabled: true, impact: 'High', cmd: '"C:\\Program Files\\Boostly\\DriverBoost\\DBoost.exe" /tray /scan-on-start', bad: true });
    if (!pc.svcs.some(s => s.id === 'DBoostSvc')) {
      pc.svcs.push({ id: 'DBoostSvc', name: 'DriverBoost Update Service', desc: 'Keeps DriverBoost Pro running and up to date.', status: 'Running', start: 'Automatic', logon: 'Local System', path: '"C:\\Program Files\\Boostly\\DriverBoost\\DBoostSvc.exe"', pid: 4404, deps: [], bad: true, spawns: proc });
      pc.svcs.sort((a, b) => a.name.localeCompare(b.name));
    }
    const wu = svcBy(pc, 'wuauserv'); wu.start = 'Disabled'; wu.status = 'Stopped'; wu.pid = 0;
  };
  // --- Chapter 6: reported emails ---
  SC.reportedOn = (w) => {
    if (w.portal.msgs.some(m => m.camp === 'c-r1')) return;
    const now = Date.now();
    const R = [
      { camp: 'c-r1', box: 'snibbles', by: 'snibbles', from: 'it-helpdesk@mochi-local.com', fromName: 'Mochi IT Helpdesk', subject: 'ACTION REQUIRED: Your mailbox is 99% full', truth: 'phish', ip: BAD.phishMta,
        auth: { spf: 'fail', dkim: 'none', dmarc: 'fail' }, body: ['Dear user,', 'Your mailbox has reached 99% of its storage limit. You will STOP receiving emails in 24 hours.', 'To keep your emails, verify your account now:', '[[VERIFY MY MAILBOX]]', 'Thank you,', 'IT Helpdesk Team'],
        links: [{ text: 'VERIFY MY MAILBOX', url: 'http://mochi-local.com/owa/verify.php?u=snibbles' }], tells: ['The sender is mochi-local.com, not mochi.local (a lookalike).', 'SPF and DMARC failed: the sending server isn\'t allowed to send for that domain.', 'Scary deadline ("24 hours").', 'The link goes to mochi-local.com, a fake login page.'] },
      { camp: 'c-r2', box: 'bhoneypaw', by: 'bhoneypaw', from: 'billing@sugarsupply.example', fromName: 'Sugar Supply Co.', subject: 'Invoice #4471 for November', truth: 'clean', ip: '198.51.100.201',
        body: ['Hello Mochi Co.,', 'Please find attached invoice #4471 for your November orders (caster sugar, 40 kg; matcha powder, 2 kg).', 'Payment terms are net 30, same as always.', 'Thanks for your business!', 'Sugar Supply Co. Accounts'],
        attach: [{ name: 'Invoice_4471.pdf', size: 88 }], tells: ['Sugar Supply is a real vendor Mochi Co. buys from (see their "order shipped" emails).', 'SPF, DKIM and DMARC all pass.', 'The invoice matches real orders, and it\'s a plain PDF.', 'No pressure, no strange links.'] },
      { camp: 'c-r3', box: 'dbao', by: 'dbao', from: 'marsha.mallow.ceo@freemail.example', fromName: 'Marsha Mallow', subject: 'Quick favor (confidential)', truth: 'phish', ip: '203.0.113.120', replyTo: 'marsha.mallow.ceo@freemail.example',
        auth: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, body: ['Dumpling,', 'Are you at your desk? I need you to buy 5 gift cards (100 each) for a client surprise. I\'m in meetings all day so I can\'t talk.', 'Scratch off the codes and email me photos ASAP. Keep this between us.', 'Marsha', 'Sent from my phone'],
        tells: ['The name says Marsha, but the address is a free email account, not mochi.local.', 'Gift cards + secret + urgent + "can\'t talk" = the classic CEO scam.', 'SPF passing only proves freemail.example sent it, not that Marsha did!', 'Always check with the real person another way (walk over or call her real number).'] },
      { camp: 'c-r4', box: 'pribbitson', by: 'pribbitson', from: 'llatte@mochi.local', fromName: 'Lulu Latte', subject: 'Team lunch Friday?', truth: 'clean', ip: '10.0.0.10',
        body: ['Hiii front counter crew!', 'Want to do team lunch on Friday? I\'m thinking the noodle place. Reply with a ramen emoji if you\'re in!', 'Lulu'],
        tells: ['It\'s from a coworker\'s real mochi.local address and came from our own server.', 'Nothing is being asked for except lunch plans.', 'Pip reported it because it said "lunch" and Pip was hungry. Fair.'] },
      { camp: 'c-r5', box: 'mmallow', by: 'mmallow', from: 'docs@docu-sign-mochi.example', fromName: 'DocuSign via Mochi HR', subject: 'Payroll change waiting for your signature', truth: 'phish', ip: '198.51.100.90',
        auth: { spf: 'softfail', dkim: 'none', dmarc: 'fail' }, body: ['You have a document waiting: "Payroll direct deposit update - December".', 'Please review and sign before 5:00 PM today or the change will be cancelled.', '[[REVIEW DOCUMENT]]', 'Powered by DocuSign'],
        links: [{ text: 'REVIEW DOCUMENT', url: 'https://mochi-payroll-update.example/signin?doc=8812' }], tells: ['The link goes to mochi-payroll-update.example, not a real DocuSign address.', 'DMARC failed and DKIM is missing.', 'A deadline "before 5 PM today".', 'Mochi Co. doesn\'t do payroll through DocuSign.'] },
    ];
    R.forEach((m, i) => {
      const t = now - (i * 35 + 20) * MIN;
      const x = addMsg(w, Object.assign({ t, reported: { by: m.by, t: t + 15 * MIN } }, m));
      delete x.by;
    });
  };
  SC.reportedOff = (w) => { SC.reportedOn(w); for (const m of w.portal.msgs) if (m.reported && /^c-r\d$/.test(m.camp)) m.verdict = m.truth; };
  // --- Chapter 6: Jelly typed her password into the fake page ---
  SC.jellyOn = (w) => {
    SC.reportedOn(w);
    if (w.portal.msgs.some(m => m.camp === 'c-r1' && m.box === 'jjellybean')) return;
    const src = w.portal.msgs.find(m => m.camp === 'c-r1');
    for (const box of ['jjellybean', 'dbao', 'mmallow', 'hnutmeg', 'llatte', 'cchurro']) {
      const m = addMsg(w, Object.assign({}, src, { id: undefined, box, reported: null, verdict: null, clicked: box === 'jjellybean' }));
      m.id = 'm' + (w.portal.nextMsg - 1);
    }
    w.portal.rules.push({ id: 'ir' + (w.portal.nextRule++), box: 'jjellybean', name: '.', enabled: true, cond: 'Apply to all messages', actions: ['Forward the message to accounting.mochi@freemail.example', 'Move the message to folder: RSS Feeds', 'Mark the message as read'],
      created: Date.now() - 50 * MIN, createdFrom: BAD.jellyLogin, bad: true });
    w.portal.rules.push({ id: 'ir' + (w.portal.nextRule++), box: 'jjellybean', name: 'Invoices to folder', enabled: true, cond: 'Subject includes "invoice"', actions: ['Move the message to folder: Invoices'], created: Date.now() - 80 * DAY, createdFrom: '10.0.0.35' });
    w.portal.signins.push({ user: 'jjellybean', ip: BAD.jellyLogin, t: Date.now() - 55 * MIN, app: 'Mochi Mail (web)', country: 'Unknown', ok: true }, { user: 'jjellybean', ip: IP['LAPTOP-05'], t: Date.now() - 3 * HOUR, app: 'Mochi Mail (web)', country: 'Mochi Office', ok: true });
  };
  SC.jellyOff = (w) => {
    SC.jellyOn(w);
    w.portal.rules = w.portal.rules.filter(x => !x.bad);
    softDelete(w, w.portal.msgs.filter(m => m.camp === 'c-r1'), 'story');
    if (!isBlocked(w, 'mochi-local.com')) w.portal.block.push({ value: 'mochi-local.com', kind: 'domain', action: 'Block', added: Date.now(), by: 'Administrator', expires: 'Never', notes: 'Phishing: fake mailbox-full page' });
  };
  // --- Chapter 7: Bun keeps getting locked out by an old saved password on Register 2 ---
  SC.bunOn = (w) => {
    const now = Date.now();
    for (let i = 7; i >= 0; i--) {
      const t = now - i * 11 * MIN - 2 * MIN;
      for (let k = 0; k < 5; k++) addEvent(w, 'Security', 4625, t - (5 - k) * 9000, { user: 'bhopkins', ws: 'FRONT-PC-02', ip: IP['FRONT-PC-02'], type: 3, sub: '0xC000006A' });
      addEvent(w, 'Security', 4740, t, { user: 'bhopkins', caller: 'FRONT-PC-02' });
      if (i) addEvent(w, 'Security', 4767, t + 6 * MIN, { user: 'bhopkins', subj: 'kbyteworth' });
    }
  };
  // --- Chapter 7: password spray over Remote Desktop ---
  SC.sprayOn = (w) => {
    const now = Date.now();
    const names = ['administrator', 'admin', 'bhopkins', 'mmallow', 'dbao', 'kbyteworth', 'llatte', 'ttaro', 'hnutmeg', 'guest', 'test', 'scanner', 'mwhiskers', 'snibbles', 'cchurro', 'pribbitson', 'backup', 'jjellybean', 'zsprinkle', 'mmatcha'];
    let t = now - 75 * MIN;
    for (let round = 0; round < 3; round++) {
      for (const n of names) {
        t += 2000 + (n.length * 137) % 3000;
        if (round === 2 && n === 'ttaro') {
          addEvent(w, 'Security', 4624, t, { user: 'ttaro', ws: 'kali', ip: BAD.spray, type: 10, lid: '0x9F12AB', port: 50412 });
          continue;
        }
        addEvent(w, 'Security', 4625, t, { user: n, ws: 'kali', ip: BAD.spray, type: 3, sub: A.user(w, n) ? '0xC000006A' : '0xC0000064', port: 0 });
      }
      t += 14 * MIN;
    }
    if (!w.fw.rules.some(r => r.name === 'Temp vendor RDP access')) fwAdd(w, { name: 'Temp vendor RDP access', group: '', dir: 'in', profile: 'All', action: 'Allow', protocol: 'TCP', localPort: '3389', remoteAddr: 'Any',
      program: 'Any', desc: 'For the oven repair company. Remove after the visit! -Kiwi (3 months ago)' }, 'story').created = now - 92 * DAY;
    const u = A.user(w, 'ttaro'); if (u) { u.lastLogon = t; }
    w.log = w.log.filter(e => e.by !== 'story');
  };
  SC.sprayOff = (w) => {
    if (!w.fw.rules.some(r => r.name === 'Temp vendor RDP access')) SC.sprayOn(w);
    const r = w.fw.rules.find(r => r.name === 'Temp vendor RDP access'); if (r) r.enabled = false;
    if (!fwBlocks(w, BAD.spray)) fwAdd(w, { name: 'Block password spray 203.0.113.66', dir: 'in', action: 'Block', remoteAddr: BAD.spray, protocol: 'Any' }, 'story');
    w.log = w.log.filter(e => e.by !== 'story');
  };
  // --- Chapter 7: a sneaky admin account made at 3 AM with Jelly's stolen password ---
  SC.rogueOn = (w) => {
    if (!A.user(w, 'svc-backup2')) {
      const u = A.createUser(w, { sam: 'svc-backup2', name: 'svc-backup2', parent: A.OU.users, pwd: 'Backup!2026svc', enabled: true, desc: '' }, 'story');
      const night = new Date(); night.setHours(3, 12, 7, 0); if (night.getTime() > Date.now()) night.setDate(night.getDate() - 1);
      u.created = night.getTime(); u.modified = night.getTime() + 61000; u.lastLogon = night.getTime() + 9 * MIN;
      A.findGroup(w, 'Domain Admins').members.push(u.id);
      const t = night.getTime();
      addEvent(w, 'Security', 4624, t - 3 * MIN, { user: 'jjellybean', ws: '-', ip: BAD.jellyLogin, type: 3, lid: '0x8A41F2' });
      addEvent(w, 'Security', 4720, t, { subj: 'jjellybean', user: 'svc-backup2', lid: '0x8A41F2' });
      addEvent(w, 'Security', 4724, t + 2000, { subj: 'jjellybean', user: 'svc-backup2', lid: '0x8A41F2' });
      addEvent(w, 'Security', 4722, t + 3000, { subj: 'jjellybean', user: 'svc-backup2', lid: '0x8A41F2' });
      addEvent(w, 'Security', 4728, t + 61000, { subj: 'jjellybean', user: 'svc-backup2', group: 'Domain Admins', memberDn: 'CN=svc-backup2,CN=Users,DC=mochi,DC=local', lid: '0x8A41F2' });
      addEvent(w, 'Security', 4624, t + 9 * MIN, { user: 'svc-backup2', ws: '-', ip: BAD.jellyLogin, type: 3, lid: '0x8B0C11', admin: true });
      addEvent(w, 'Security', 4672, t + 9 * MIN + 1, { user: 'svc-backup2', lid: '0x8B0C11' });
      addEvent(w, 'Security', 4634, t + 40 * MIN, { user: 'svc-backup2', lid: '0x8B0C11' });
      w.log = w.log.filter(e => e.by !== 'story');
    }
  };
  SC.rogueOff = (w) => {
    SC.rogueOn(w);
    const u = A.user(w, 'svc-backup2'); u.enabled = false; u.desc = 'Disabled: made by an attacker. Kept as evidence.';
    const da = A.findGroup(w, 'Domain Admins'); da.members = da.members.filter(m => m !== 'svc-backup2');
  };
  // --- Chapter 9: ransomware ("Crumble") starts on FRONT-PC-01 and scrambles the Recipes share ---
  SC.ransomOn = (w) => {
    const now = Date.now();
    const F = w.files['D:\\Shares\\Recipes'];
    if (!F.files.some(f => /\.crumbled$/.test(f.name))) {
      F.files = F.files.map(f => f.name === 'Shopping list.txt' ? f : Object.assign({}, f, { name: f.name + '.crumbled', t: now - 12 * MIN, size: f.size + 1 }));
      F.files.push({ name: 'README_RESTORE_FILES.txt', size: 2, t: now - 11 * MIN, note: true });
    }
    const d = device(w, 'FRONT-PC-01'); d.risk = 'High'; d.exposure = 'High';
    if (!w.portal.alerts.some(a => a.camp === 'crumble')) {
      addMsg(w, { camp: 'c-ransom', box: 'hnutmeg', from: 'orders@sweet-cookie-wholesale.example', fromName: 'Sweet Cookie Wholesale', subject: 'Big cookie order! Form attached', truth: 'phish', ip: '198.51.100.155',
        auth: { spf: 'fail', dkim: 'none', dmarc: 'fail' }, body: ['Hello!', 'We want to order 500 cookies for a wedding. Please fill in the attached order form today!', 'Best,', 'Sweet Cookie Wholesale'], attach: [{ name: 'Cookie_Order_Form.pdf.exe', size: 612 }], t: now - 26 * MIN, clicked: true });
      addAlert(w, { camp: 'crumble', title: 'Ransomware behavior detected in the file system', severity: 'High', category: 'Ransomware', device: 'FRONT-PC-01', user: 'hnutmeg', t: now - 12 * MIN,
        story: [`${new Date(now - 26 * MIN).toLocaleTimeString()}  hnutmeg received "Big cookie order! Form attached" from orders@sweet-cookie-wholesale.example`,
          `${new Date(now - 18 * MIN).toLocaleTimeString()}  outlook.exe saved Cookie_Order_Form.pdf.exe to Downloads`,
          `${new Date(now - 17 * MIN).toLocaleTimeString()}  Cookie_Order_Form.pdf.exe was opened by hnutmeg`,
          `${new Date(now - 16 * MIN).toLocaleTimeString()}  Cookie_Order_Form.pdf.exe connected to 192.0.2.150:443`,
          `${new Date(now - 12 * MIN).toLocaleTimeString()}  crumble.exe renamed 9 files on \\\\DC01\\Recipes to *.crumbled`,
          `${new Date(now - 11 * MIN).toLocaleTimeString()}  crumble.exe wrote README_RESTORE_FILES.txt`] });
      addAlert(w, { camp: 'crumble', title: 'Suspicious file opened from an email attachment', severity: 'Medium', category: 'Execution', device: 'FRONT-PC-01', user: 'hnutmeg', t: now - 17 * MIN,
        story: ['Cookie_Order_Form.pdf.exe has a double extension: it pretends to be a PDF but it\'s a program.'] });
      addAlert(w, { camp: 'crumble', title: 'Connection to a known command and control server', severity: 'High', category: 'CommandAndControl', device: 'FRONT-PC-01', user: 'hnutmeg', t: now - 16 * MIN,
        story: ['FRONT-PC-01 talked to 192.0.2.150, an address known to control "Crumble" ransomware.'] });
    }
  };
  SC.ransomOff = (w) => {
    SC.ransomOn(w);
    const F = w.files['D:\\Shares\\Recipes'];
    F.files = JSON.parse(JSON.stringify(F.snaps[0].files));
    const d = device(w, 'FRONT-PC-01'); d.isolated = true;
    for (const a of w.portal.alerts) if (a.camp === 'crumble') a.status = 'Resolved';
    if (!fwBlocks(w, BAD.c2, 'out')) fwAdd(w, { name: 'Block Crumble C2 192.0.2.150', dir: 'out', action: 'Block', remoteAddr: BAD.c2, protocol: 'Any' }, 'story');
    w.log = w.log.filter(e => e.by !== 'story');
  };

  // ================================================================
  // seed + upgrade
  // ================================================================
  function seed(w) {
    const r = rng(77231);
    const now = Date.now();
    w.events = []; w.evRec = 18000;
    for (const o of w.objects) if (o.type === 'computer' && IP[o.name]) o.ip = IP[o.name];
    noise(w, r, now);
    fwSeed(w);
    portalSeed(w, r, now);
    pcsSeed(w, r);
    w.pcs.DC01 = serverPc(rng(4410));
    for (const pc of Object.values(w.pcs)) pcExtras(pc);
    gpoSeed(w, r, now);
    filesSeed(w, now);
    w.answers = {};
    w.sec = 1;
    return w;
  }
  // Old saves (made before this file existed) get everything added the first time they're opened.
  function ensure(w) {
    if (w && !w.sec) seed(w);
    if (w && w.pcs && !w.pcs.DC01) w.pcs.DC01 = serverPc(rng(4410));
    if (w && w.pcs) for (const pc of Object.values(w.pcs)) pcExtras(pc);
    return w;
  }
  function nameOf(w, id) {
    const [k, ...rest] = String(id).split(':'); const v = rest.join(':');
    if (k === 'fw') { const r = fwRule(w, v); return r ? `firewall rule "${r.name}"` : 'a firewall rule'; }
    if (k === 'mail') { const m = msg(w, v); return m ? `the email "${m.subject}" (${m.box})` : 'an email'; }
    if (k === 'mrule') return 'an inbox rule';
    if (k === 'block') return `the block list entry ${v}`;
    if (k === 'dev') return `device ${v}`;
    if (k === 'alert') return 'an alert';
    if (k === 'gpo') { const x = gpo(w, v); return x ? `GPO "${x.name}"` : 'a GPO'; }
    if (k === 'file') return `files in ${v}`;
    if (k === 'pc' && rest[1] === 'svc') { const pc = w.pcs && w.pcs[rest[0]], sv = pc && (pc.svcs || []).find(x => lc(x.id) === lc(rest[2])); return `the ${sv ? sv.name : rest[2]} service on ${rest[0]}`; }
    if (k === 'pc' && rest[1] === 'printjob') return `a print job on ${rest[0]}`;
    if (k === 'pc' && rest[1] === 'printq') return `the print queue on ${rest[0]}`;
    if (k === 'pc' && rest[1] === 'svcs') return `Services on ${rest[0]}`;
    if (k === 'pc') return `${rest[0]} (${rest.slice(1).join(' ')})`;
    if (k === 'evt') return `the ${v} log`;
    return null;
  }

  window.SEC = {
    IP, BAD, HOME_PC, MIN, HOUR, DAY,
    seed, ensure, stamp, read, nameOf,
    // events
    EVT, LOGS, evInfo, addEvent, eventsOf, clearLog,
    // firewall
    addrCovers, validAddrList, fwBlocks, fwAllows, fwRule, fwAdd, fwSet, fwRemove,
    // security center
    msgHeaders, msg, campaign, setVerdict, softDelete, restoreMsg, blockAdd, blockRemove, isBlocked, inboxRules, ruleSet, ruleRemove, device, isolate, alertSet, addAlert,
    // pcs
    procBy, pcCpu, endTask, setStartup, uninstall, setRtp, scan, threatAction, restoreThreat, pcRead,
    // services and printers
    SVC_START, pcExtras, svcsOf, svcBy, svcStart, svcStop, svcRestart, svcSetStart, printersOf, printerBy, spoolerOn, jobCancel, jobPause,
    // group policy
    GP, GP_FOLDERS, gpDef, DDP_ID, DDCP_ID, gpo, linksAt, linksOf, gpoCreate, gpoDelete, gpoRename, gpoSetStatus, link, unlink, linkSet, setBlocked, isBlockedOU, gpSet, effective, domainPolicy, minPwLen, lockoutThreshold,
    // files
    fileDelete, restoreSnap,
    SC,
  };
})();
