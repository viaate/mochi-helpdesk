// ps-sec.js: more PowerShell for DC01, past Active Directory: event logs (Get-WinEvent, Get-EventLog),
// Windows Firewall (the NetSecurity module), Group Policy (the GroupPolicy module), the domain
// password policy, and the file shares. Same engine as ps.js; the commands change the world through sec.js.
(function () {
  'use strict';
  const A = window.AD, SEC = window.SEC, L = window.PS.lib;
  const { def, P, PSError, hide, list, lc, str, isObj, wild } = L;
  const W = ctx => SEC.ensure(ctx.w);
  const pad2 = n => String(n).padStart(2, '0');
  const ts = mins => { const d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), m = mins % 60; return (d ? d + '.' : '') + pad2(h) + ':' + pad2(m) + ':00'; };

  // ---------------- event logs ----------------
  function evObj(e) {
    const i = SEC.evInfo(e);
    const v = { TimeCreated: new Date(i.t), Id: i.id, LevelDisplayName: i.level, Message: i.message, ProviderName: i.source, LogName: i.log, MachineName: i.computer,
      RecordId: i.record, KeywordsDisplayNames: [i.keywords], TaskDisplayName: i.task, UserId: null };
    for (const k of Object.keys(i.data)) hide(v, 'd_' + k, i.data[k]);
    hide(v, '__type', 'EventLogRecord'); hide(v, '__table', ['TimeCreated', 'Id', 'LevelDisplayName', 'Message']); hide(v, '__head', '   ProviderName: ' + i.source);
    return v;
  }
  const logName = (w, n) => {
    const all = SEC.LOGS.windows.concat(SEC.LOGS.services);
    const hit = all.find(x => lc(x) === lc(n));
    if (!hit) throw new PSError(`There is not an event log on the localhost computer that matches "${n}".`, 'ObjectNotFound', `Logs here: ${all.join(', ')}`);
    return hit;
  };
  function idMatch(spec) { // 4625 or 4625,4740 or a list
    const ids = list(spec).flatMap(x => String(x).split(',')).map(x => Number(String(x).trim())).filter(x => !isNaN(x));
    return ids.length ? (id => ids.includes(id)) : (() => true);
  }
  def('Get-WinEvent', { params: { LogName: P('list', 0), MaxEvents: P('int'), FilterHashtable: P('hash'), ListLog: P('list'), Oldest: P('switch') },
    syn: "Get-WinEvent [-LogName] <log> [-MaxEvents <n>]\nGet-WinEvent -FilterHashtable @{LogName='Security'; Id=4625}\nGet-WinEvent -ListLog *",
    desc: 'Reads Windows event logs. -FilterHashtable is the fast, precise way: LogName, Id, StartTime, EndTime.',
    ex: ['Get-WinEvent -LogName Security -MaxEvents 10', "Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4740} | Format-List TimeCreated,Message", "Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625} | Measure-Object"],
    run: (ctx, a) => {
      const w = W(ctx);
      if (a.ListLog !== undefined) {
        const pat = wild(list(a.ListLog)[0] || '*');
        return SEC.LOGS.windows.concat(SEC.LOGS.services).filter(n => pat.test(n)).map(n => { const v = { LogMode: 'Circular', MaximumSizeInBytes: n === 'Security' ? 134217728 : 20971520, RecordCount: w.events.filter(e => e.log === n).length, LogName: n }; hide(v, '__table', ['LogMode', 'MaximumSizeInBytes', 'RecordCount', 'LogName']); return v; });
      }
      let log, pred = () => true;
      if (a.FilterHashtable) {
        const h = {}; for (const k of Object.keys(a.FilterHashtable)) h[lc(k)] = a.FilterHashtable[k];
        if (h.logname === undefined) throw new PSError('The specified hashtable needs a LogName (or ProviderName) key.', 'InvalidArgument', "Example: @{LogName='Security'; Id=4625}");
        log = logName(w, str(list(h.logname)[0]));
        const idp = h.id !== undefined ? idMatch(h.id) : () => true;
        const st = h.starttime ? new Date(h.starttime).getTime() : 0, et = h.endtime ? new Date(h.endtime).getTime() : Infinity;
        pred = e => idp(e.id) && e.t >= st && e.t <= et;
      } else {
        if (a.LogName === undefined) throw new PSError('Specify a log with -LogName (like Security or System) or use -FilterHashtable.', 'InvalidArgument');
        log = logName(w, str(list(a.LogName)[0]));
      }
      SEC.read(w, 'evt:' + log, 'ps');
      let evs = SEC.eventsOf(w, log).filter(pred);
      if (!evs.length) throw new PSError('No events were found that match the specified selection criteria.', 'ObjectNotFound');
      if (a.Oldest) evs = evs.reverse();
      if (a.MaxEvents) evs = evs.slice(0, a.MaxEvents);
      return evs.map(evObj);
    } });
  const ENTRY = { 'Audit Success': 'SuccessAudit', 'Audit Failure': 'FailureAudit', Information: 'Information', Warning: 'Warning', Error: 'Error' };
  def('Get-EventLog', { params: { LogName: P('string', 0), InstanceId: P('list', 1), Newest: P('int'), EntryType: P('list'), After: P('any'), Before: P('any') },
    syn: 'Get-EventLog [-LogName] <log> [-InstanceId <ids>] [-Newest <n>] [-EntryType FailureAudit|SuccessAudit|Error|Warning]',
    desc: 'The older way to read Application, Security and System. Get-WinEvent is newer and can read every log.',
    ex: ['Get-EventLog -LogName Security -InstanceId 4625 -Newest 20', 'Get-EventLog Security -EntryType FailureAudit -Newest 5'],
    run: (ctx, a) => {
      const w = W(ctx);
      if (!a.LogName) throw new PSError('Specify -LogName (Application, Security or System).', 'InvalidArgument');
      const log = logName(w, a.LogName);
      if (!['Application', 'Security', 'System'].includes(log) && !SEC.LOGS.services.includes(log)) throw new PSError(`The event log '${a.LogName}' on computer '.' does not exist.`, 'ObjectNotFound');
      SEC.read(w, 'evt:' + log, 'ps');
      const idp = a.InstanceId !== undefined ? idMatch(a.InstanceId) : () => true;
      const types = a.EntryType ? list(a.EntryType).map(x => lc(x)) : null;
      let evs = SEC.eventsOf(w, log).filter(e => idp(e.id)).filter(e => { if (!types) return true; const i = SEC.evInfo(e); return types.includes(lc(i.log === 'Security' ? ENTRY[i.keywords] : ENTRY[i.level])); });
      if (a.After) evs = evs.filter(e => e.t > new Date(a.After).getTime());
      if (a.Before) evs = evs.filter(e => e.t < new Date(a.Before).getTime());
      if (a.Newest) evs = evs.slice(0, a.Newest);
      if (!evs.length) throw new PSError('No matches found', 'ObjectNotFound');
      return evs.map(e => {
        const i = SEC.evInfo(e);
        const v = { Index: i.record, Time: new Date(i.t), EntryType: i.log === 'Security' ? ENTRY[i.keywords] : ENTRY[i.level], Source: i.source, InstanceID: i.id, Message: i.message, MachineName: i.computer, UserName: null };
        hide(v, '__table', ['Index', 'Time', 'EntryType', 'Source', 'InstanceID', 'Message']);
        return v;
      });
    } });
  def('Clear-EventLog', { params: { LogName: P('list', 0) }, syn: 'Clear-EventLog [-LogName] <log>', desc: 'Deletes every event in a log. Attackers do this to hide! Event 1102 records that it happened.', ex: ['Clear-EventLog -LogName Application'],
    run: async (ctx, a) => {
      const w = W(ctx);
      for (const n of list(a.LogName)) { const log = logName(w, str(n)); if (!(await ctx.confirm(a, 'Clear', log))) continue; SEC.clearLog(w, log, 'ps'); }
      return [];
    } });

  // ---------------- Windows Firewall ----------------
  const DIRN = { in: 'Inbound', out: 'Outbound' };
  const ruleName = r => r.sys ? r.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) : '{' + (r.guid || (r.guid = ('00000000' + (r.id.length * 2654435761 >>> 0).toString(16)).slice(-8) + '-' + r.id.replace(/\D/g, '').padStart(4, '0') + '-4' + 'a1c' + '-9e2b-' + (r.created || 1).toString(16).slice(-12).padStart(12, '0'))) + '}';
  function fwObj(w, r) {
    const v = { Name: ruleName(r), DisplayName: r.name, Description: r.desc || '', DisplayGroup: r.group || '', Group: r.group ? '@FirewallAPI.dll,-' + (28000 + r.group.length * 37) : '', Enabled: r.enabled ? 'True' : 'False',
      Profile: r.profile === 'All' ? 'Any' : r.profile.replace(/\s/g, ''), Platform: [], Direction: DIRN[r.dir], Action: r.action, EdgeTraversalPolicy: 'Block', LooseSourceMapping: false, LocalOnlyMapping: false,
      Owner: '', PrimaryStatus: 'OK', Status: 'The rule was parsed successfully from the store. (65536)', EnforcementStatus: 'NotApplicable', PolicyStoreSource: 'PersistentStore', PolicyStoreSourceType: 'Local' };
    hide(v, '__fw', r.id); hide(v, '__type', 'CimInstance#MSFT_NetFirewallRule'); hide(v, '__ad', true);
    return v;
  }
  function findRules(ctx, a) {
    const w = W(ctx);
    let rs = w.fw.rules.slice();
    if (a.InputObject !== undefined) { const ids = list(a.InputObject).filter(isObj).map(o => o.__fw).filter(Boolean); rs = rs.filter(r => ids.includes(r.id)); }
    if (a.DisplayName !== undefined) { const pats = list(a.DisplayName).map(x => wild(str(x))); rs = rs.filter(r => pats.some(p => p.test(r.name))); }
    if (a.Name !== undefined) { const pats = list(a.Name).map(x => wild(str(x))); rs = rs.filter(r => pats.some(p => p.test(ruleName(r)) || p.test(r.name))); }
    if (a.DisplayGroup !== undefined) { const p = wild(str(a.DisplayGroup)); rs = rs.filter(r => p.test(r.group || '')); }
    if (a.Direction !== undefined) { const d = /^in/i.test(str(a.Direction)) ? 'in' : 'out'; rs = rs.filter(r => r.dir === d); }
    if (a.Enabled !== undefined) { const on = /^(true|1)$/i.test(str(a.Enabled)); rs = rs.filter(r => r.enabled === on); }
    if (a.Action !== undefined) rs = rs.filter(r => lc(r.action) === lc(a.Action));
    return rs;
  }
  const RULE_PARAMS = { DisplayName: P('list', 0), Name: P('list'), DisplayGroup: P('string'), Direction: P('string'), Enabled: P('string'), Action: P('string'), InputObject: P('any') };
  def('Get-NetFirewallRule', { params: RULE_PARAMS, pipe: 'InputObject', all: false,
    syn: "Get-NetFirewallRule [-DisplayName <name with *>] [-Direction Inbound|Outbound] [-Enabled True|False] [-Action Allow|Block]",
    desc: 'Lists firewall rules on this server. Pipe one into Get-NetFirewallAddressFilter or Get-NetFirewallPortFilter to see its addresses and ports.',
    ex: ["Get-NetFirewallRule -DisplayName 'Remote Desktop*' | Format-Table DisplayName,Enabled,Direction,Action", "Get-NetFirewallRule -Action Block", "Get-NetFirewallRule -DisplayName 'Temp*' | Get-NetFirewallAddressFilter"],
    run: (ctx, a) => {
      const w = W(ctx);
      const rs = findRules(ctx, a);
      const dirs = new Set(rs.map(r => r.dir)); if (!rs.length && a.Direction === undefined) { dirs.add('in'); dirs.add('out'); }
      for (const d of dirs) SEC.read(w, 'fw:list:' + d, 'ps');
      rs.forEach(r => SEC.read(w, 'fw:' + r.id, 'ps'));
      if (!rs.length && (a.DisplayName !== undefined || a.Name !== undefined)) throw new PSError(`No MSFT_NetFirewallRule objects found with property 'DisplayName' equal to '${str(a.DisplayName || a.Name)}'. Verify the value of the property and retry.`, 'ObjectNotFound', 'Wildcards help: -DisplayName \'*RDP*\'');
      return rs.map(r => fwObj(w, r));
    } });
  def('Get-NetFirewallAddressFilter', { params: { AssociatedNetFirewallRule: P('any', 0) }, pipe: 'AssociatedNetFirewallRule', syn: 'Get-NetFirewallRule -DisplayName <name> | Get-NetFirewallAddressFilter', desc: 'Shows the local and remote addresses a rule applies to.', ex: ["Get-NetFirewallRule -DisplayName 'Temp*' | Get-NetFirewallAddressFilter"],
    run: (ctx, a) => {
      const w = W(ctx), r = isObj(a.AssociatedNetFirewallRule) && SEC.fwRule(w, a.AssociatedNetFirewallRule.__fw);
      if (!r) throw new PSError('Pipe a rule in: Get-NetFirewallRule -DisplayName <name> | Get-NetFirewallAddressFilter', 'InvalidArgument');
      SEC.read(w, 'fw:' + r.id, 'ps');
      const v = { LocalAddress: r.localAddr, RemoteAddress: r.remoteAddr }; hide(v, '__ad', true); return [v];
    } });
  def('Get-NetFirewallPortFilter', { params: { AssociatedNetFirewallRule: P('any', 0) }, pipe: 'AssociatedNetFirewallRule', syn: 'Get-NetFirewallRule -DisplayName <name> | Get-NetFirewallPortFilter', desc: 'Shows the protocol and ports a rule applies to.', ex: ["Get-NetFirewallRule -DisplayName 'Remote Desktop*' | Get-NetFirewallPortFilter"],
    run: (ctx, a) => {
      const w = W(ctx), r = isObj(a.AssociatedNetFirewallRule) && SEC.fwRule(w, a.AssociatedNetFirewallRule.__fw);
      if (!r) throw new PSError('Pipe a rule in: Get-NetFirewallRule -DisplayName <name> | Get-NetFirewallPortFilter', 'InvalidArgument');
      const v = { Protocol: r.protocol, LocalPort: r.localPort, RemotePort: r.remotePort, IcmpType: 'Any', DynamicTarget: 'Any' }; hide(v, '__ad', true); return [v];
    } });
  const PROTOS = ['Any', 'TCP', 'UDP', 'ICMPv4', 'ICMPv6', 'IGMP', 'GRE'];
  function normAddr(v, pname) {
    const s = list(v).map(str).join(', ');
    if (!s) return 'Any';
    if (!SEC.validAddrList(s.replace(/\s/g, ''))) throw new PSError(`The address is invalid. Addresses may be specified as IP addresses, ranges, or subnets. Also, the following address keywords are allowed in certain places: LocalSubnet, DNS, DHCP, WINS, DefaultGateway, Internet, Intranet, IntranetRemoteAccess, PlayToDevice. Keywords can be restricted to IPv4 or IPv6 by appending a 4 or a 6.`, 'InvalidArgument', `Check -${pname}. Examples: 203.0.113.66   10.0.0.0/24   10.0.0.5-10.0.0.9`);
    return s.split(',').map(x => x.trim()).map(x => /^any$/i.test(x) ? 'Any' : /^localsubnet$/i.test(x) ? 'LocalSubnet' : x).join(', ');
  }
  function normProfile(v) {
    const ps = list(v).flatMap(x => str(x).split(',')).map(x => x.trim()).filter(Boolean);
    if (!ps.length || ps.some(x => /^(any|all)$/i.test(x))) return 'All';
    const ok = ['Domain', 'Private', 'Public'];
    const got = ok.filter(o => ps.some(x => lc(x) === lc(o)));
    return got.length === 3 ? 'All' : got.join(', ') || 'All';
  }
  def('New-NetFirewallRule', { params: { DisplayName: P('string', 0), Direction: P('string'), Action: P('string'), RemoteAddress: P('list'), LocalAddress: P('list'), Protocol: P('string'), LocalPort: P('list'), RemotePort: P('list'),
    Profile: P('list'), Program: P('string'), Description: P('string'), Enabled: P('string'), Group: P('string'), Name: P('string') },
    syn: 'New-NetFirewallRule -DisplayName <name> -Direction Inbound|Outbound -Action Allow|Block [-RemoteAddress <ip,...>] [-Protocol TCP|UDP|Any] [-LocalPort <port>] [-Profile Any]',
    desc: 'Makes a new firewall rule. Block rules beat allow rules.',
    ex: ["New-NetFirewallRule -DisplayName 'Block 203.0.113.66' -Direction Inbound -RemoteAddress 203.0.113.66 -Action Block", "New-NetFirewallRule -DisplayName 'Block C2 out' -Direction Outbound -RemoteAddress 192.0.2.150 -Action Block"],
    run: async (ctx, a) => {
      const w = W(ctx);
      if (a.DisplayName === undefined) a.DisplayName = await ctx.askParam('New-NetFirewallRule', 'DisplayName');
      const dir = a.Direction === undefined ? 'in' : /^in/i.test(a.Direction) ? 'in' : /^out/i.test(a.Direction) ? 'out' : null;
      if (!dir) throw new PSError(`Cannot bind parameter 'Direction'. Cannot convert value "${a.Direction}" to type "Direction".`, 'InvalidArgument', 'Use Inbound or Outbound.');
      const action = a.Action === undefined ? 'Allow' : ['Allow', 'Block'].find(x => lc(x) === lc(a.Action));
      if (!action) throw new PSError(`Cannot bind parameter 'Action'. Cannot convert value "${a.Action}" to type "Action".`, 'InvalidArgument', 'Use Allow or Block.');
      const protocol = a.Protocol === undefined ? 'Any' : PROTOS.find(x => lc(x) === lc(a.Protocol));
      if (!protocol) throw new PSError(`The value "${a.Protocol}" is not a valid protocol.`, 'InvalidArgument', 'Use TCP, UDP, ICMPv4 or Any.');
      const lp = a.LocalPort === undefined ? 'Any' : list(a.LocalPort).map(str).join(', '), rp = a.RemotePort === undefined ? 'Any' : list(a.RemotePort).map(str).join(', ');
      if ((lp !== 'Any' || rp !== 'Any') && !['TCP', 'UDP'].includes(protocol)) throw new PSError('The port filter is only valid for TCP and UDP. Specify -Protocol TCP or -Protocol UDP.', 'InvalidArgument');
      const r = SEC.fwAdd(w, { name: str(a.DisplayName), desc: a.Description || '', dir, action, protocol, localPort: lp, remotePort: rp, remoteAddr: normAddr(a.RemoteAddress, 'RemoteAddress'),
        localAddr: normAddr(a.LocalAddress, 'LocalAddress'), profile: normProfile(a.Profile), program: a.Program || 'Any', enabled: a.Enabled === undefined ? true : /^(true|1)$/i.test(a.Enabled), group: a.Group || '' }, 'ps');
      return [fwObj(w, r)];
    } });
  function ruleAction(name, desc, fn, ex) {
    def(name, { params: RULE_PARAMS, pipe: 'InputObject', syn: `${name} -DisplayName <name>`, desc, ex: [ex],
      run: async (ctx, a) => {
        const w = W(ctx);
        if (a.DisplayName === undefined && a.Name === undefined && a.InputObject === undefined && a.DisplayGroup === undefined) throw new PSError('Say which rule: -DisplayName \'name\' (wildcards work), or pipe rules in from Get-NetFirewallRule.', 'InvalidArgument');
        const rs = findRules(ctx, a);
        if (!rs.length) throw new PSError(`No MSFT_NetFirewallRule objects found with property 'DisplayName' equal to '${str(a.DisplayName || a.Name || '')}'. Verify the value of the property and retry.`, 'ObjectNotFound', 'Get-NetFirewallRule -DisplayName \'*part*\' finds names.');
        for (const r of rs) await fn(ctx, w, r, a);
        return [];
      } });
  }
  ruleAction('Enable-NetFirewallRule', 'Turns rules on.', (ctx, w, r) => SEC.fwSet(w, r, { enabled: true }, 'ps'), "Enable-NetFirewallRule -DisplayName 'Remote Event Log Management (RPC)'");
  ruleAction('Disable-NetFirewallRule', 'Turns rules off (they stay in the list).', (ctx, w, r) => SEC.fwSet(w, r, { enabled: false }, 'ps'), "Disable-NetFirewallRule -DisplayName 'Temp vendor RDP access'");
  ruleAction('Remove-NetFirewallRule', 'Deletes rules for good.', async (ctx, w, r, a) => { if (await ctx.confirm(a, 'Remove', r.name)) SEC.fwRemove(w, r, 'ps'); }, "Remove-NetFirewallRule -DisplayName 'Old rule'");
  def('Set-NetFirewallRule', { params: Object.assign({}, RULE_PARAMS, { NewDisplayName: P('string'), RemoteAddress: P('list'), LocalAddress: P('list'), LocalPort: P('list'), Protocol: P('string'), Profile: P('list'), Description: P('string') }), pipe: 'InputObject',
    syn: "Set-NetFirewallRule -DisplayName <name> [-Enabled True|False] [-Action Allow|Block] [-RemoteAddress <ips>] [-NewDisplayName <name>]", desc: 'Changes rules.',
    ex: ["Set-NetFirewallRule -DisplayName 'Remote Desktop - User Mode (TCP-In)' -RemoteAddress LocalSubnet"],
    run: (ctx, a) => {
      const w = W(ctx);
      const sel = { DisplayName: a.DisplayName, Name: a.Name, InputObject: a.InputObject, DisplayGroup: a.DisplayGroup, Direction: a.Direction };
      const rs = findRules(ctx, sel);
      if (!rs.length) throw new PSError('No MSFT_NetFirewallRule objects found that match. Verify the value of the property and retry.', 'ObjectNotFound');
      for (const r of rs) {
        const at = {};
        if (a.Enabled !== undefined) at.enabled = /^(true|1)$/i.test(a.Enabled);
        if (a.Action !== undefined) { const x = ['Allow', 'Block'].find(y => lc(y) === lc(a.Action)); if (!x) throw new PSError('Use -Action Allow or Block.', 'InvalidArgument'); at.action = x; }
        if (a.RemoteAddress !== undefined) at.remoteAddr = normAddr(a.RemoteAddress, 'RemoteAddress');
        if (a.LocalAddress !== undefined) at.localAddr = normAddr(a.LocalAddress, 'LocalAddress');
        if (a.Profile !== undefined) at.profile = normProfile(a.Profile);
        if (a.Description !== undefined) at.desc = a.Description;
        if (a.NewDisplayName !== undefined) { if (r.sys) throw new PSError('The predefined rule\'s name can\'t be changed.', 'PermissionDenied'); at.name = a.NewDisplayName; }
        if (a.LocalPort !== undefined || a.Protocol !== undefined) { if (r.sys) throw new PSError('Ports and protocol of a predefined rule can\'t be changed.', 'PermissionDenied'); if (a.Protocol !== undefined) at.protocol = PROTOS.find(x => lc(x) === lc(a.Protocol)) || r.protocol; if (a.LocalPort !== undefined) at.localPort = list(a.LocalPort).map(str).join(', '); }
        SEC.fwSet(w, r, at, 'ps');
      }
      return [];
    } });
  def('Get-NetFirewallProfile', { params: { Name: P('list', 0) }, syn: 'Get-NetFirewallProfile', desc: 'Shows the Domain, Private and Public firewall profiles.', ex: ['Get-NetFirewallProfile | Format-Table Name,Enabled,DefaultInboundAction'],
    run: (ctx, a) => {
      const w = W(ctx);
      return Object.keys(w.fw.profiles).filter(n => a.Name === undefined || list(a.Name).some(x => lc(x) === lc(n))).map(n => { const p = w.fw.profiles[n]; const v = { Name: n, Enabled: p.on ? 'True' : 'False', DefaultInboundAction: p.inbound, DefaultOutboundAction: p.outbound, LogFileName: '%systemroot%\\system32\\LogFiles\\Firewall\\pfirewall.log', LogBlocked: 'False' }; hide(v, '__ad', true); return v; });
    } });
  def('Test-NetConnection', { aliases: ['tnc'], params: { ComputerName: P('string', 0), Port: P('int'), CommonTCPPort: P('string') }, syn: 'Test-NetConnection <computer> [-Port <n>]', desc: 'Checks if this server can reach a computer (and a port).',
    ex: ['Test-NetConnection FRONT-PC-01', 'Test-NetConnection 192.0.2.150 -Port 443'],
    run: (ctx, a) => {
      const w = W(ctx);
      const name = a.ComputerName || 'internetbeacon.msedge.net';
      const ip = SEC.IP[String(name).toUpperCase()] || (/^\d+\.\d+\.\d+\.\d+$/.test(name) ? name : '13.107.4.52');
      const dev = SEC.device(w, name) || w.portal.devices.find(d => d.ip === ip);
      const isolated = dev && dev.isolated;
      const blocked = SEC.fwBlocks(w, ip, 'out', a.Port || null) || SEC.fwBlocks(w, ip, 'out');
      const ok = !isolated && !blocked && !(dev && !dev.isolated && false);
      const v = { ComputerName: name, RemoteAddress: ip, InterfaceAlias: 'Ethernet', SourceAddress: '10.0.0.10' };
      if (a.Port) Object.assign(v, { RemotePort: a.Port, TcpTestSucceeded: ok ? 'True' : 'False' }); else Object.assign(v, { PingSucceeded: ok ? 'True' : 'False', PingReplyDetails: ok ? '(RTT) : 1 ms' : '' });
      hide(v, '__ad', true);
      if (!ok) ctx.out(`WARNING: ${a.Port ? 'TCP connect' : 'Ping'} to ${ip}${a.Port ? ':' + a.Port : ''} failed${isolated ? ' (that device is isolated)' : blocked ? ' (blocked by a firewall rule)' : ''}`, 'warn');
      return [v];
    } });

  // ---------------- Group Policy ----------------
  const gid = x => x.id.replace(/[{}]/g, '').toLowerCase();
  const STATUS = { 'All settings enabled': 'AllSettingsEnabled', 'User configuration settings disabled': 'UserSettingsDisabled', 'Computer configuration settings disabled': 'ComputerSettingsDisabled', 'All settings disabled': 'AllSettingsDisabled' };
  function gpoObj(x) {
    const v = { DisplayName: x.name, DomainName: A.DOMAIN, Owner: 'MOCHI\\Domain Admins', Id: gid(x), GpoStatus: STATUS[x.status] || 'AllSettingsEnabled', Description: '', CreationTime: new Date(x.created),
      ModificationTime: new Date(x.modified), UserVersion: 'AD Version: 0, SysVol Version: 0', ComputerVersion: `AD Version: ${x.ver}, SysVol Version: ${x.ver}`, WmiFilter: '' };
    hide(v, '__gpo', x.id); hide(v, '__ad', true); return v;
  }
  function needGpo(w, a, pname) {
    const n = a.Name !== undefined ? a.Name : a.Guid !== undefined ? a.Guid : a.Id;
    if (n === undefined) throw new PSError(`Specify the GPO with -Name.`, 'InvalidArgument');
    const s = isObj(n) ? n.__gpo : str(n);
    const x = SEC.gpo(w, s) || w.gpo.gpos.find(g => gid(g) === lc(s).replace(/[{}]/g, ''));
    if (!x) throw new PSError(`The GPO named '${s}' was not found in the ${A.DOMAIN} domain.`, 'ObjectNotFound', 'Get-GPO -All | Select DisplayName lists them.');
    return x;
  }
  function needOU(w, target) {
    const c = A.container(w, String(target || ''));
    if (!c || !(c.kind === 'ou' || c.kind === 'domain')) throw new PSError(`The "${target}" is not a valid domain, site, or organizational unit.`, 'InvalidArgument', "Use a full DN, like 'OU=Workstations,OU=Mochi Co,DC=mochi,DC=local'.");
    return c;
  }
  def('Get-GPO', { params: { Name: P('string', 0), Guid: P('string'), All: P('switch') }, syn: 'Get-GPO [-Name] <name>\nGet-GPO -All', desc: 'Gets Group Policy Objects.', ex: ['Get-GPO -All | Select-Object DisplayName,GpoStatus', "Get-GPO -Name 'Default Domain Policy'"],
    run: (ctx, a) => { const w = W(ctx); if (a.All || (a.Name === undefined && a.Guid === undefined)) return w.gpo.gpos.map(gpoObj); return [gpoObj(needGpo(w, a))]; } });
  def('New-GPO', { params: { Name: P('string', 0), Comment: P('string') }, syn: 'New-GPO [-Name] <name>', desc: 'Makes a new, empty GPO. It does nothing until you link it somewhere with New-GPLink.', ex: ["New-GPO -Name 'Block USB storage'"],
    run: async (ctx, a) => { const w = W(ctx); if (a.Name === undefined) a.Name = await ctx.askParam('New-GPO', 'Name'); try { return [gpoObj(SEC.gpoCreate(w, a.Name, 'ps'))]; } catch (e) { throw new PSError(e.message, 'ResourceExists'); } } });
  def('Remove-GPO', { params: { Name: P('string', 0) }, syn: 'Remove-GPO [-Name] <name>', desc: 'Deletes a GPO and all its links.', ex: ["Remove-GPO -Name 'Old GPO'"],
    run: async (ctx, a) => { const w = W(ctx); const x = needGpo(w, a); if (!(await ctx.confirm(a, 'Remove', x.name))) return []; try { SEC.gpoDelete(w, x, 'ps'); } catch (e) { throw new PSError(e.message, 'PermissionDenied'); } return []; } });
  function linkObj(w, x, l) { const v = { GpoId: gid(x), DisplayName: x.name, Enabled: l.enabled, Enforced: l.enforced, Target: l.dn, Order: l.order }; hide(v, '__ad', true); return v; }
  const yes = v => v === undefined ? undefined : /^(yes|true|1)$/i.test(str(v));
  def('New-GPLink', { params: { Name: P('string', 0), Target: P('string', 1), LinkEnabled: P('string'), Enforced: P('string'), Guid: P('string') }, pipe: 'Name',
    syn: "New-GPLink [-Name] <GPO name> [-Target] <OU DN> [-LinkEnabled Yes|No] [-Enforced Yes|No]", desc: 'Links a GPO to the domain or an OU, so its settings apply to the computers and users in there.',
    ex: ["New-GPLink -Name 'Block USB storage' -Target 'OU=Workstations,OU=Mochi Co,DC=mochi,DC=local'"],
    run: (ctx, a) => {
      const w = W(ctx); const x = needGpo(w, a); const c = needOU(w, a.Target);
      try { SEC.link(w, x, c.dn, 'ps'); } catch (e) { throw new PSError(e.message, 'ResourceExists'); }
      const l = SEC.linksAt(w, c.dn).find(l => l.gpo === x.id);
      if (yes(a.LinkEnabled) === false) SEC.linkSet(w, l, { enabled: false }, 'ps');
      if (yes(a.Enforced)) SEC.linkSet(w, l, { enforced: true }, 'ps');
      return [linkObj(w, x, l)];
    } });
  def('Set-GPLink', { params: { Name: P('string', 0), Target: P('string', 1), LinkEnabled: P('string'), Enforced: P('string'), Order: P('int') }, syn: "Set-GPLink -Name <GPO> -Target <OU DN> [-LinkEnabled Yes|No] [-Enforced Yes|No]", desc: 'Changes a GPO link.',
    ex: ["Set-GPLink -Name 'Laptop Settings' -Target 'OU=Laptops,OU=Workstations,OU=Mochi Co,DC=mochi,DC=local' -Enforced Yes"],
    run: (ctx, a) => {
      const w = W(ctx); const x = needGpo(w, a); const c = needOU(w, a.Target);
      const l = SEC.linksAt(w, c.dn).find(l => l.gpo === x.id); if (!l) throw new PSError(`The GPO "${x.name}" is not linked to "${c.dn}".`, 'ObjectNotFound');
      const at = {}; if (yes(a.LinkEnabled) !== undefined) at.enabled = yes(a.LinkEnabled); if (yes(a.Enforced) !== undefined) at.enforced = yes(a.Enforced);
      SEC.linkSet(w, l, at, 'ps'); return [linkObj(w, x, l)];
    } });
  def('Remove-GPLink', { params: { Name: P('string', 0), Target: P('string', 1) }, syn: "Remove-GPLink [-Name] <GPO> [-Target] <OU DN>", desc: 'Unlinks a GPO from an OU (the GPO itself stays).', ex: ["Remove-GPLink -Name 'Test' -Target 'OU=Mochi Co,DC=mochi,DC=local'"],
    run: (ctx, a) => { const w = W(ctx); const x = needGpo(w, a); const c = needOU(w, a.Target); if (!SEC.linksAt(w, c.dn).some(l => l.gpo === x.id)) throw new PSError(`The GPO "${x.name}" is not linked to "${c.dn}".`, 'ObjectNotFound'); SEC.unlink(w, x, c.dn, 'ps'); return []; } });
  def('Get-GPInheritance', { params: { Target: P('string', 0) }, syn: "Get-GPInheritance [-Target] <OU DN>", desc: 'Shows which GPOs apply to an OU, and in what order (the first one wins).',
    ex: ["Get-GPInheritance -Target 'OU=Laptops,OU=Workstations,OU=Mochi Co,DC=mochi,DC=local'"],
    run: (ctx, a) => {
      const w = W(ctx); const c = needOU(w, a.Target);
      SEC.read(w, 'gpo:view', 'ps');
      // build the inherited list the way GPMC shows it: closest first, enforced on top
      const parts = A.normDN(c.dn).split(','), root = A.normDN(A.ROOT).split(',').length, chain = [];
      for (let i = 0; i <= parts.length - root; i++) chain.push(parts.slice(i).join(','));
      const all = []; const enf = [];
      chain.forEach(dn => SEC.linksAt(w, dn).filter(l => l.enabled).forEach(l => (l.enforced ? enf : all).push(l)));
      const ordered = enf.reverse().concat(all);
      const name = l => (SEC.gpo(w, l.gpo) || {}).name;
      const v = { Name: c.name || A.DOMAIN, ContainerType: c.kind === 'domain' ? 'Domain' : 'OU', Path: c.dn, GpoInheritanceBlocked: SEC.isBlockedOU(w, c.dn) ? 'Yes' : 'No',
        GpoLinks: SEC.linksAt(w, c.dn).map(name), InheritedGpoLinks: ordered.map(name) };
      hide(v, '__ad', true);
      return [v, { __fmt: true, lines: ['Inherited GPOs, in order (1 wins):', ...ordered.map((l, i) => `  ${i + 1}. ${name(l)}${l.enforced ? '  (Enforced)' : ''}   from ${l.dn}`), ''] }];
    } });
  def('Set-GPInheritance', { params: { Target: P('string', 0), IsBlocked: P('string') }, syn: "Set-GPInheritance [-Target] <OU DN> -IsBlocked Yes|No", desc: 'Blocks (or unblocks) GPOs from above. Enforced links still get through.', ex: ["Set-GPInheritance -Target 'OU=IT,OU=Staff,OU=Mochi Co,DC=mochi,DC=local' -IsBlocked No"],
    run: (ctx, a) => { const w = W(ctx); const c = needOU(w, a.Target); SEC.setBlocked(w, c.dn, yes(a.IsBlocked), 'ps'); return []; } });
  // Set-GPRegistryValue: the registry-backed settings we know about map onto the GPO editor's settings
  const REG = {
    'hklm\\software\\policies\\microsoft\\windows\\removablestoragedevices!deny_all': v => ['DenyAllRemovable', Number(v) ? { state: 'Enabled' } : { state: 'Disabled' }],
    'hklm\\software\\microsoft\\windows\\currentversion\\policies\\system!inactivitytimeoutsecs': v => ['InactivityLimit', Number(v)],
    'hklm\\software\\policies\\microsoft\\windows defender!disableantispyware': v => ['DisableAntiSpyware', Number(v) ? { state: 'Enabled' } : { state: 'Disabled' }],
    'hklm\\software\\policies\\microsoft\\windows defender\\real-time protection!disablerealtimemonitoring': v => ['DisableRealtimeMonitoring', Number(v) ? { state: 'Enabled' } : { state: 'Disabled' }],
    'hklm\\software\\microsoft\\windows\\currentversion\\policies\\explorer!nodrivetypeautorun': v => ['NoAutorun', Number(v) ? { state: 'Enabled', opts: { drives: 'All drives' } } : { state: 'Disabled' }],
    'hklm\\software\\policies\\microsoft\\windows nt\\terminal services!fdenytsconnections': v => ['AllowRDP', Number(v) ? { state: 'Disabled' } : { state: 'Enabled' }],
  };
  def('Set-GPRegistryValue', { params: { Name: P('string', 0), Key: P('string'), ValueName: P('string'), Type: P('string'), Value: P('any') },
    syn: "Set-GPRegistryValue -Name <GPO> -Key <HKLM\\...> -ValueName <name> -Type DWord -Value <n>", desc: 'Sets a registry-based policy inside a GPO (most Administrative Templates are registry values).',
    ex: ["Set-GPRegistryValue -Name 'Block USB storage' -Key 'HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices' -ValueName Deny_All -Type DWord -Value 1"],
    run: (ctx, a) => {
      const w = W(ctx); const x = needGpo(w, a);
      const k = lc(String(a.Key || '').replace(/^hkey_local_machine/i, 'HKLM').replace(/\\+$/, '') + '!' + (a.ValueName || ''));
      const m = REG[k];
      if (!m) throw new PSError('That registry value isn\'t one this practice domain understands.', 'NotImplemented', 'Known: ...\\RemovableStorageDevices Deny_All, ...\\Policies\\System InactivityTimeoutSecs, ...\\Windows NT\\Terminal Services fDenyTSConnections. Or use the Group Policy Management Editor.');
      const [key, val] = m(a.Value);
      SEC.gpSet(w, x, key, val, 'ps');
      const v = { DisplayName: x.name, DomainName: A.DOMAIN, Id: gid(x), GpoStatus: STATUS[x.status] }; hide(v, '__ad', true); return [v];
    } });
  function reportLines(w, x) {
    const out = ['', `${x.name}`, `Data collected on: ${new Date().toLocaleString()}`, '', 'Links', ...(SEC.linksOf(w, x.id).map(l => `  ${A.canonical(l.dn)}   Enforced: ${l.enforced ? 'Yes' : 'No'}   Link Status: ${l.enabled ? 'Enabled' : 'Disabled'}`)), ''];
    const keys = Object.keys(x.settings);
    if (!keys.length) out.push('No settings defined.');
    for (const k of keys) {
      const d = SEC.gpDef(k), v = x.settings[k];
      const shown = d.kind === 'adm' ? v.state + (v.opts ? ' ' + Object.values(v.opts).join(', ') : '') : typeof v === 'boolean' ? (v ? 'Enabled' : 'Disabled') : v + (d.unit ? ' ' + d.unit : '');
      out.push(`  ${d.path.slice(0, 1).join('')} > ... > ${d.path[d.path.length - 1]}`, `      ${d.name}: ${shown}`);
    }
    out.push('');
    return out;
  }
  def('Get-GPOReport', { params: { Name: P('string', 0), ReportType: P('string'), Path: P('string'), All: P('switch') }, syn: "Get-GPOReport -Name <GPO> -ReportType Html|Xml", desc: 'Shows every setting in a GPO and where it is linked.',
    ex: ["Get-GPOReport -Name 'Default Domain Policy' -ReportType Html"],
    run: (ctx, a) => {
      const w = W(ctx); SEC.read(w, 'gpo:view', 'ps');
      const xs = a.All ? w.gpo.gpos : [needGpo(w, a)];
      return [{ __fmt: true, lines: xs.flatMap(x => reportLines(w, x)) }];
    } });
  def('gpupdate', { params: { Force: P('switch'), Target: P('string') }, raw: true, syn: 'gpupdate /force', desc: 'Asks this computer to apply Group Policy now instead of waiting (about 90 minutes).', ex: ['gpupdate /force'],
    run: () => [{ __fmt: true, lines: ['Updating policy...', '', 'Computer Policy update has completed successfully.', 'User Policy update has completed successfully.', ''] }] });
  def('Invoke-GPUpdate', { params: { Computer: P('string'), Force: P('switch') }, syn: 'Invoke-GPUpdate -Computer <name> -Force', desc: 'Tells another computer to refresh Group Policy.', ex: ['Invoke-GPUpdate -Computer LAPTOP-01 -Force'], run: () => [] });

  // ---------------- domain password policy (ActiveDirectory module) ----------------
  function ddpObj(w) {
    const p = SEC.domainPolicy(w);
    const v = { ComplexityEnabled: p.PasswordComplexity !== false, DistinguishedName: A.ROOT, LockoutDuration: ts(p.LockoutDuration || 0), LockoutObservationWindow: ts(p.ResetLockoutCount || 0), LockoutThreshold: p.LockoutBadCount || 0,
      MaxPasswordAge: (p.MaximumPasswordAge || 0) + '.00:00:00', MinPasswordAge: (p.MinimumPasswordAge || 0) + '.00:00:00', MinPasswordLength: p.MinimumPasswordLength || 0, objectClass: ['domainDNS'],
      objectGuid: 'e3f1c2a8-77c4-4a6b-9f6e-3c3d2b1a0f11', PasswordHistoryCount: p.PasswordHistorySize || 0, ReversibleEncryptionEnabled: !!p.ClearTextPassword };
    hide(v, '__ad', true); return v;
  }
  def('Get-ADDefaultDomainPasswordPolicy', { params: { Identity: P('any', 0) }, syn: 'Get-ADDefaultDomainPasswordPolicy', desc: 'Shows the password and lockout rules for every domain account (they come from the Default Domain Policy GPO).', ex: ['Get-ADDefaultDomainPasswordPolicy'],
    run: ctx => { const w = W(ctx); SEC.read(w, 'gpo:view', 'ps'); return [ddpObj(w)]; } });
  def('Set-ADDefaultDomainPasswordPolicy', { params: { Identity: P('any', 0), MinPasswordLength: P('int'), PasswordHistoryCount: P('int'), ComplexityEnabled: P('bool'), LockoutThreshold: P('int'), LockoutDuration: P('string'), LockoutObservationWindow: P('string'), MaxPasswordAge: P('string'), MinPasswordAge: P('string'), ReversibleEncryptionEnabled: P('bool') },
    syn: 'Set-ADDefaultDomainPasswordPolicy -Identity mochi.local [-MinPasswordLength <n>] [-LockoutThreshold <n>] [-ComplexityEnabled $true]', desc: 'Changes the domain password rules (it edits the Default Domain Policy for you).',
    ex: ['Set-ADDefaultDomainPasswordPolicy -Identity mochi.local -MinPasswordLength 14'],
    run: (ctx, a) => {
      const w = W(ctx); const x = SEC.gpo(w, SEC.DDP_ID);
      const days = s => { const m = String(s).match(/^(\d+)(?:\.|$)/); return m ? Number(m[1]) : Number(s); };
      const mins = s => { const m = String(s).match(/^(?:(\d+)\.)?(\d+):(\d+)/); return m ? (Number(m[1] || 0) * 1440 + Number(m[2]) * 60 + Number(m[3])) : Number(s); };
      const set = (k, v) => { if (v !== undefined) SEC.gpSet(w, x, k, v, 'ps'); };
      if (a.MinPasswordLength !== undefined && (a.MinPasswordLength < 0 || a.MinPasswordLength > 14)) throw new PSError('The value for MinPasswordLength must be between 0 and 14 here.', 'InvalidArgument');
      set('MinimumPasswordLength', a.MinPasswordLength); set('PasswordHistorySize', a.PasswordHistoryCount); set('PasswordComplexity', a.ComplexityEnabled); set('LockoutBadCount', a.LockoutThreshold);
      set('ClearTextPassword', a.ReversibleEncryptionEnabled);
      if (a.LockoutDuration !== undefined) set('LockoutDuration', mins(a.LockoutDuration)); if (a.LockoutObservationWindow !== undefined) set('ResetLockoutCount', mins(a.LockoutObservationWindow));
      if (a.MaxPasswordAge !== undefined) set('MaximumPasswordAge', days(a.MaxPasswordAge)); if (a.MinPasswordAge !== undefined) set('MinimumPasswordAge', days(a.MinPasswordAge));
      return [];
    } });

  // ---------------- files on the shares (D:\Shares\...) ----------------
  const FT = n => /\.crumbled$/i.test(n) ? 'CRUMBLED File' : ({ docx: 'Microsoft Word Document', pdf: 'PDF Document', txt: 'Text Document', xlsx: 'Microsoft Excel Worksheet', pptx: 'Microsoft PowerPoint Presentation', jpg: 'JPG File', png: 'PNG File' }[n.split('.').pop().toLowerCase()] || 'File');
  const normPath = p => String(p || '').replace(/\//g, '\\').replace(/\\+$/, '').replace(/^\\\\dc01\\/i, 'D:\\Shares\\');
  function folderOf(w, p) { const k = Object.keys(w.files).find(f => lc(f) === lc(normPath(p))); return k || null; }
  const oldLs = L.CMDS['get-childitem'].run, oldRm = L.CMDS['remove-item'] ? L.CMDS['remove-item'].run : null;
  def('Get-ChildItem', { aliases: ['ls', 'dir', 'gci'], params: { Path: P('string', 0), Filter: P('string'), Include: P('list') }, syn: 'Get-ChildItem [<folder>] [-Filter *.txt]', desc: 'Lists files. Try ls D:\\Shares\\Recipes',
    ex: ['ls', 'Get-ChildItem D:\\Shares\\Recipes', "Get-ChildItem D:\\Shares\\Recipes -Filter *.crumbled"],
    run: (ctx, a) => {
      const w = W(ctx);
      const p = normPath(a.Path);
      if (/^d:(\\shares)?$/i.test(p) || /^d:\\?$/i.test(p)) {
        const kids = /shares$/i.test(p) ? Object.keys(w.files).map(f => f.split('\\').pop()) : ['Shares'];
        return [{ __fmt: true, lines: ['', `    Directory: ${/shares$/i.test(p) ? 'D:\\Shares' : 'D:\\'}`, '', 'Mode                 LastWriteTime         Length Name', '----                 -------------         ------ ----', ...kids.map(k => `d-----         12/1/2026   9:00 AM                ${k}`), ''] }];
      }
      const f = folderOf(w, p);
      if (!f) { if (a.Path && /^[a-z]:\\/i.test(p) && !/^c:\\users\\administrator$/i.test(p)) throw new PSError(`Cannot find path '${p}' because it does not exist.`, 'ObjectNotFound', 'Shares live in D:\\Shares (Recipes, Office, Photos).'); return oldLs(ctx, a); }
      SEC.read(w, 'file:' + f, 'ps');
      const pat = a.Filter ? wild(a.Filter) : null;
      const files = w.files[f].files.filter(x => !pat || pat.test(x.name)).sort((x, y) => x.name.localeCompare(y.name));
      return files.map(x => { const v = { Mode: '-a----', LastWriteTime: new Date(x.t), Length: x.size * 1024, Name: x.name }; hide(v, '__file', f + '\\' + x.name); hide(v, '__table', ['Mode', 'LastWriteTime', 'Length', 'Name']); hide(v, '__head', `    Directory: ${f}`); return v; });
    } });
  def('Remove-Item', { aliases: ['del', 'rm', 'erase', 'ri'], params: { Path: P('list', 0), Force: P('switch'), Recurse: P('switch'), InputObject: P('any') }, pipe: 'InputObject', syn: 'Remove-Item <file>', desc: 'Deletes files.',
    ex: ['Remove-Item D:\\Shares\\Recipes\\README_RESTORE_FILES.txt', 'Get-ChildItem D:\\Shares\\Recipes -Filter *.crumbled | Remove-Item'],
    run: (ctx, a) => {
      const w = W(ctx);
      const targets = a.InputObject !== undefined && isObj(a.InputObject) && a.InputObject.__file ? [a.InputObject.__file] : list(a.Path).map(normPath);
      if (!targets.length) throw new PSError('Say which file: Remove-Item <path>', 'InvalidArgument');
      for (const t of targets) {
        const i = t.lastIndexOf('\\'), folder = folderOf(w, t.slice(0, i)), name = t.slice(i + 1);
        if (!folder) throw new PSError(`Cannot find path '${t}' because it does not exist.`, 'ObjectNotFound');
        const pat = wild(name); const hits = w.files[folder].files.filter(x => pat.test(x.name));
        if (!hits.length) throw new PSError(`Cannot find path '${t}' because it does not exist.`, 'ObjectNotFound');
        hits.forEach(x => SEC.fileDelete(w, folder, x.name, 'ps'));
      }
      return [];
    } });
  const oldCat = L.CMDS['get-content'].run;
  L.CMDS['get-content'].run = (ctx, a) => {
    const w = W(ctx); const t = normPath(a.Path); const i = t.lastIndexOf('\\'); const folder = i > 0 ? folderOf(w, t.slice(0, i)) : null;
    if (folder) {
      const f = w.files[folder].files.find(x => lc(x.name) === lc(t.slice(i + 1)));
      if (!f) throw new PSError(`Cannot find path '${t}' because it does not exist.`, 'ObjectNotFound');
      if (f.note) return ['OOPS! Your recipes have been CRUMBLED.', '', 'Every file on this share is now locked. Send 2 bitcoin to the Crumble gang', 'within 48 hours or never bake again. Do NOT call IT. (We know you will.)', '', '- Crumble'];
      if (/\.txt$/i.test(f.name)) return ['- caster sugar (40 kg)', '- matcha powder', '- strawberries for daifuku', '- MORE sprinkles'];
      throw new PSError('This is a binary file. Open it with its app instead.', 'InvalidData');
    }
    return oldCat(ctx, a);
  };

  // ---------------- help ----------------
  L.HELP_INDEX.splice(L.HELP_INDEX.length - 3, 0,
    '  Event logs        Get-WinEvent  Get-EventLog  Clear-EventLog',
    '  Firewall          Get-NetFirewallRule  New-NetFirewallRule  Set-NetFirewallRule  Enable-NetFirewallRule',
    '                    Disable-NetFirewallRule  Remove-NetFirewallRule  Get-NetFirewallAddressFilter  Test-NetConnection',
    '  Group Policy      Get-GPO  New-GPO  New-GPLink  Remove-GPLink  Get-GPInheritance  Set-GPRegistryValue  Get-GPOReport',
    '                    Get-ADDefaultDomainPasswordPolicy  Set-ADDefaultDomainPasswordPolicy  gpupdate',
    '  Files             ls D:\\Shares\\Recipes  Remove-Item  Group-Object', '');

  // ---------------- services (CompTIA A+ territory) ----------------
  // Get-Service and friends, like Windows PowerShell 5.1: -ComputerName works on Get-Service and Set-Service;
  // for the others, pipe a service in: Get-Service -ComputerName PC -Name Spooler | Restart-Service
  const pcName = (ctx, n) => {
    const w = W(ctx), want = n === undefined || n === null || n === '' || n === '.' || /^localhost$/i.test(str(n)) ? 'DC01' : str(n).toUpperCase();
    if (!w.pcs[want]) throw new PSError(`Cannot open Service Control Manager on computer '${str(n)}'. This operation might require other privileges.`, 'InvalidOperation', `Computers here: ${Object.keys(w.pcs).join(', ')}`);
    return want;
  };
  function svcObj(pc, s) {
    const v = { Status: s.status, Name: s.id, DisplayName: s.name, StartType: s.start === 'Automatic (Delayed Start)' ? 'Automatic' : s.start, MachineName: pc === 'DC01' ? '.' : pc };
    hide(v, '__svc', [pc, s.id]); hide(v, '__type', 'ServiceController'); hide(v, '__table', ['Status', 'Name', 'DisplayName']);
    return v;
  }
  function svcTargets(ctx, a, verb) {
    const w = W(ctx);
    if (isObj(a.InputObject) && a.InputObject.__svc) { const [pc, id] = a.InputObject.__svc; return [[pc, SEC.svcBy(w.pcs[pc], id)]]; }
    const names = list(a.Name !== undefined ? a.Name : a.InputObject).map(str).filter(Boolean);
    if (!names.length) throw new PSError(`Say which service: ${verb} -Name <name>`, 'InvalidArgument', `For another computer: Get-Service -ComputerName OFFICE-PC-02 -Name Spooler | ${verb}`);
    const pc = pcName(ctx, a.ComputerName), all = SEC.svcsOf(w.pcs[pc]), out = [];
    for (const n of names) {
      const re = wild(n), hit = all.filter(s => re.test(s.id) || re.test(s.name));
      if (!hit.length) throw new PSError(`Cannot find any service with service name '${n}'.`, 'ObjectNotFound', 'Get-Service lists them all. Use the short Name (like Spooler), or wildcards: Get-Service *print*');
      hit.forEach(s => out.push([pc, s]));
    }
    return out;
  }
  const SVC_P = { Name: P('list', 0), InputObject: P('any'), PassThru: P('switch'), Force: P('switch') };
  def('Get-Service', { aliases: ['gsv'], params: { Name: P('list', 0), DisplayName: P('list'), ComputerName: P('string') },
    syn: 'Get-Service [[-Name] <name with *>] [-DisplayName <name>] [-ComputerName <computer>]',
    desc: 'Lists Windows services: background programs like the Print Spooler and Windows Update. Status says if it is running; StartType says what happens at startup.',
    ex: ['Get-Service Spooler', "Get-Service -ComputerName BAKERY-PC-01 -Name Spooler | Format-List *", "Get-Service | Where-Object Status -eq 'Stopped'", 'Get-Service -DisplayName *update*'],
    run: (ctx, a) => {
      const w = W(ctx), pc = pcName(ctx, a.ComputerName);
      let ss = SEC.svcsOf(w.pcs[pc]);
      SEC.pcRead(w, pc, 'svcs', 'ps');
      if (a.Name !== undefined) { const res = list(a.Name).map(str).map(wild); const got = ss.filter(s => res.some(r => r.test(s.id))); if (!got.length && !list(a.Name).some(n => /[*?]/.test(str(n)))) throw new PSError(`Cannot find any service with service name '${list(a.Name).map(str).join(', ')}'.`, 'ObjectNotFound', 'Get-Service *print* finds names with "print" in them.'); ss = got; }
      if (a.DisplayName !== undefined) { const res = list(a.DisplayName).map(str).map(wild); ss = ss.filter(s => res.some(r => r.test(s.name))); }
      return ss.map(s => svcObj(pc, s));
    } });
  const why = r => r.code === 1058 ? 'The service is Disabled. Set-Service <name> -StartupType Manual (or Automatic) first.' : r.code === 5 ? 'Windows protects this service. Access is denied, on purpose.' : r.msg;
  function svcVerb(verb, fnName, past) {
    def(verb, { params: SVC_P, pipe: 'InputObject',
      syn: `${verb} [-Name] <name>\nGet-Service -ComputerName <computer> -Name <name> | ${verb}`,
      desc: `${past} a Windows service. For another computer, pipe it in from Get-Service -ComputerName.`,
      ex: [`${verb} Spooler`, `Get-Service -ComputerName BAKERY-PC-01 -Name Spooler | ${verb}`],
      run: (ctx, a) => {
        const w = W(ctx), out = [];
        for (const [pc, s] of svcTargets(ctx, a, verb)) {
          const r = SEC[fnName](w, pc, s.id, 'ps');
          if (r.err) throw new PSError(`Service '${s.name} (${s.id})' cannot be ${verb === 'Stop-Service' ? 'stopped' : 'started'} due to the following error: Cannot ${verb === 'Stop-Service' ? 'open' : 'start'} ${s.id} service on computer '${pc === 'DC01' ? '.' : pc}'.`, 'InvalidOperation', why(r));
          if (a.PassThru) out.push(svcObj(pc, SEC.svcBy(w.pcs[pc], s.id)));
        }
        return out;
      } });
  }
  svcVerb('Start-Service', 'svcStart', 'Starts');
  svcVerb('Stop-Service', 'svcStop', 'Stops');
  svcVerb('Restart-Service', 'svcRestart', 'Stops and starts');
  def('Set-Service', { params: Object.assign({ ComputerName: P('string'), StartupType: P('string'), Status: P('string') }, SVC_P), pipe: 'InputObject',
    syn: 'Set-Service [-Name] <name> [-ComputerName <computer>] -StartupType Automatic|Manual|Disabled [-Status Running|Stopped]',
    desc: 'Changes a service: its startup type, and (with -Status) starts or stops it.',
    ex: ['Set-Service -ComputerName OFFICE-PC-02 -Name wuauserv -StartupType Manual', 'Set-Service Spooler -StartupType Automatic -Status Running'],
    run: (ctx, a) => {
      const w = W(ctx), out = [];
      let st = null;
      if (a.StartupType !== undefined) { st = ['Automatic', 'Manual', 'Disabled'].find(x => lc(x) === lc(a.StartupType)) || (/^automaticdelayedstart$/i.test(str(a.StartupType)) ? 'Automatic (Delayed Start)' : null); if (!st) throw new PSError(`Cannot bind parameter 'StartupType'. Cannot convert value "${str(a.StartupType)}" to type "System.ServiceProcess.ServiceStartMode".`, 'InvalidArgument', 'Use Automatic, Manual or Disabled.'); }
      if (a.Status !== undefined && !/^(running|stopped)$/i.test(str(a.Status))) throw new PSError(`Cannot bind parameter 'Status'.`, 'InvalidArgument', 'Use Running or Stopped.');
      if (!st && a.Status === undefined) throw new PSError('Say what to change: -StartupType Automatic|Manual|Disabled, or -Status Running|Stopped.', 'InvalidArgument');
      for (const [pc, s] of svcTargets(ctx, a, 'Set-Service')) {
        if (st) SEC.svcSetStart(w, pc, s.id, st, 'ps');
        if (a.Status !== undefined) {
          const r = /^running$/i.test(str(a.Status)) ? SEC.svcStart(w, pc, s.id, 'ps') : SEC.svcStop(w, pc, s.id, 'ps');
          if (r.err) throw new PSError(`Service '${s.name} (${s.id})' cannot be configured due to the following error: ${r.msg}`, 'InvalidOperation', why(r));
        }
        if (a.PassThru) out.push(svcObj(pc, SEC.svcBy(w.pcs[pc], s.id)));
      }
      return out;
    } });
  // Printers and print queues (the PrintManagement module)
  const spoolCheck = (w, pc) => { if (!SEC.spoolerOn(w.pcs[pc])) throw new PSError('The spooler service is not reachable. Ensure the spooler service is running.', 'ObjectNotFound', `Start-Service needs it running: Get-Service -ComputerName ${pc} -Name Spooler | Start-Service`); };
  const printerOf = (w, pc, n) => {
    const all = SEC.printersOf(w.pcs[pc]), re = wild(str(n)), pr = all.find(p => re.test(p.name));
    if (!pr) throw new PSError(`The specified printer was not found.`, 'ObjectNotFound', `Printers on ${pc}: ${all.map(p => p.name).join(', ')}`);
    return pr;
  };
  const jobNum = j => Number(String(j.id).replace(/\D/g, '')) || 0;
  function jobObj(pc, pr, j) {
    const v = { Id: jobNum(j), ComputerName: pc, PrinterName: pr.name, DocumentName: j.doc, SubmittedTime: new Date(j.t), JobStatus: j.status || 'Normal', TotalPages: j.pages, Size: j.size, UserName: j.owner };
    hide(v, '__job', [pc, pr.id, j.id]); hide(v, '__type', 'CimInstance#PrintJob'); hide(v, '__table', ['Id', 'ComputerName', 'PrinterName', 'DocumentName', 'SubmittedTime', 'JobStatus']);
    return v;
  }
  def('Get-Printer', { params: { Name: P('list', 0), ComputerName: P('string') }, syn: 'Get-Printer [[-Name] <name>] [-ComputerName <computer>]', desc: 'Lists the printers a computer knows.',
    ex: ['Get-Printer -ComputerName BAKERY-PC-01'],
    run: (ctx, a) => {
      const w = W(ctx), pc = pcName(ctx, a.ComputerName);
      spoolCheck(w, pc); SEC.pcRead(w, pc, 'printers', 'ps');
      let ps = SEC.printersOf(w.pcs[pc]);
      if (a.Name !== undefined) { const res = list(a.Name).map(str).map(wild); ps = ps.filter(p => res.some(r => r.test(p.name))); }
      return ps.map(p => { const v = { Name: p.name, ComputerName: pc, Type: 'Local', DriverName: p.model, PortName: p.port, Shared: false, Published: false, JobCount: p.queue.length }; hide(v, '__table', ['Name', 'ComputerName', 'Type', 'DriverName', 'PortName', 'Shared', 'Published']); return v; });
    } });
  def('Get-PrintJob', { params: { PrinterName: P('string', 0), ComputerName: P('string'), ID: P('int') },
    syn: 'Get-PrintJob [-PrinterName] <printer> [-ComputerName <computer>] [-ID <n>]', desc: 'Lists the jobs waiting in a printer\'s queue.',
    ex: ["Get-PrintJob -ComputerName BAKERY-PC-01 -PrinterName 'Kitchen Order Printer'"],
    run: async (ctx, a) => {
      const w = W(ctx), pc = pcName(ctx, a.ComputerName);
      if (a.PrinterName === undefined) a.PrinterName = await ctx.askParam('Get-PrintJob', 'PrinterName');
      spoolCheck(w, pc);
      const pr = printerOf(w, pc, a.PrinterName);
      SEC.pcRead(w, pc, 'printq', 'ps');
      return pr.queue.filter(j => a.ID === undefined || jobNum(j) === +a.ID).map(j => jobObj(pc, pr, j));
    } });
  def('Remove-PrintJob', { params: { PrinterName: P('string'), ComputerName: P('string'), ID: P('int'), InputObject: P('any') }, pipe: 'InputObject',
    syn: "Remove-PrintJob -ComputerName <computer> -PrinterName <printer> -ID <n>\nGet-PrintJob ... -ID <n> | Remove-PrintJob",
    desc: 'Cancels one print job. A stuck job may sit at "Deleting" until the Print Spooler restarts.',
    ex: ["Remove-PrintJob -ComputerName BAKERY-PC-01 -PrinterName 'Kitchen Order Printer' -ID 1"],
    run: (ctx, a) => {
      const w = W(ctx);
      let pc, prId, jobId;
      if (isObj(a.InputObject) && a.InputObject.__job) [pc, prId, jobId] = a.InputObject.__job;
      else {
        pc = pcName(ctx, a.ComputerName);
        if (a.PrinterName === undefined || a.ID === undefined) throw new PSError('Say which job: -PrinterName <printer> -ID <n>.', 'InvalidArgument', 'Get-PrintJob lists the IDs.');
        spoolCheck(w, pc);
        const pr = printerOf(w, pc, a.PrinterName), j = pr.queue.find(x => jobNum(x) === +a.ID);
        if (!j) throw new PSError(`The specified print job was not found.`, 'ObjectNotFound', 'Get-PrintJob lists the IDs.');
        prId = pr.id; jobId = j.id;
      }
      SEC.jobCancel(w, pc, prId, jobId, 'ps');
      return [];
    } });
  L.HELP_INDEX.splice(L.HELP_INDEX.findIndex(x => /^  Files/.test(x)) + 1, 0, '  Services          Get-Service  Start-Service  Stop-Service  Restart-Service  Set-Service',
    '  Printing          Get-Printer  Get-PrintJob  Remove-PrintJob');

  // Group-Object: handy for counting events by something
  def('Group-Object', { aliases: ['group'], params: { Property: P('list', 0), NoElement: P('switch') }, all: true, syn: 'Group-Object [-Property] <name>', desc: 'Groups items that share a value and counts them.',
    ex: ["Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625} | Group-Object Id", 'Get-ADUser -Filter * -Properties Department | Group-Object Department'],
    run: (ctx, a, input) => {
      const key = list(a.Property).map(str)[0];
      if (!key) throw new PSError('Say what to group by: Group-Object <property>', 'InvalidArgument');
      const m = new Map();
      for (const it of input) { const v = isObj(it) ? ctx.prop(it, key) : it; const k = str(v); if (!m.has(k)) m.set(k, []); m.get(k).push(it); }
      return [...m.entries()].sort((x, y) => y[1].length - x[1].length).map(([k, g]) => { const v = { Count: g.length, Name: k, Group: a.NoElement ? '' : '{' + g.slice(0, 3).map(x => isObj(x) ? (x.Name || x.DisplayName || x.Id || '...') : str(x)).join(', ') + (g.length > 3 ? '...' : '') + '}' }; hide(v, '__table', ['Count', 'Name', 'Group']); return v; });
    } });
})();
