// wf.js: Windows Defender Firewall with Advanced Security (wf.msc) on DC01, built to look and work like the
// console on Windows Server 2025: console tree, the overview page, rule lists with filters, the Actions pane,
// the New Inbound/Outbound Rule Wizard and the rule property sheets. It reuses the MMC look from aduc.css.
// Every change goes through SEC.fwAdd / SEC.fwSet / SEC.fwRemove (by 'gui'), then ctx.changed().
// onOpen(arg): 'in' or 'out' selects Inbound/Outbound Rules; a rule id ('fw12' or 'fw:fw12') selects that rule.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = s => encodeURIComponent(s), dec = s => decodeURIComponent(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const svg = (inner, vb) => `<svg viewBox="0 0 ${vb || 16} ${vb || 16}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const big = inner => svg(`<g transform="scale(2)">${inner}</g>`, 32);
  const cmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  const TITLE = 'Windows Defender Firewall with Advanced Security';

  // ---------- icons (16 px, classic console look) ----------
  const WALL = '<rect x="1.5" y="3" width="13" height="10" fill="#d4622e" stroke="#8a3a15" stroke-width=".7"/><path d="M1.5 6.3h13M1.5 9.7h13M5.5 3v3.3M10.5 3v3.3M3 6.3v3.4M8 6.3v3.4M13 6.3v3.4M5.5 9.7V13M10.5 9.7V13" stroke="#f6d2b8" stroke-width=".75"/>';
  const GLOBE = '<circle cx="5.2" cy="11" r="4.2" fill="#2f86de" stroke="#174f93" stroke-width=".6"/><path d="M2.3 9.5c.9.5 1.8.3 2.4-.4.5.7 1.3 1 2.2.8l.6 1.3c-.7.3-1.1 1-.9 1.8M3 12.8c.5-.5 1.2-.6 1.8-.2" stroke="#8fe07c" stroke-width="1" fill="none" stroke-linecap="round"/>';
  const GLOBE_FULL = '<circle cx="8" cy="8" r="6.5" fill="#2f86de" stroke="#174f93" stroke-width=".6"/><path d="M3.2 5.6c1.5.8 3 .5 4-.6.8 1.1 2.1 1.6 3.6 1.3l1 2.1c-1.1.5-1.8 1.6-1.4 2.9M4 11.4c.9-.9 2-1 3-.4" stroke="#8fe07c" stroke-width="1.3" fill="none" stroke-linecap="round"/>';
  const ROOT = `<g transform="translate(3.2 -1) scale(.8)">${WALL}</g>${GLOBE}`;
  const MON = '<rect x="1" y="2" width="14" height="10" rx=".6" fill="#e9eef3" stroke="#56636f" stroke-width=".7"/><rect x="2" y="3" width="12" height="8" fill="#1f2a36"/><path d="M2.6 9.2l2.6-2.6 2 1.6 2.8-3.4 3.4 2.2" stroke="#3fdc5a" stroke-width="1" fill="none"/><path d="M6 12v1.6h4V12" fill="#a3aeb9"/><path d="M4.5 14.2h7" stroke="#56636f" stroke-width="1.1"/>';
  const KEY = '<circle cx="5" cy="8" r="3.2" fill="#f2b700" stroke="#8d6a00" stroke-width=".7"/><circle cx="4.3" cy="8" r=".9" fill="#fff"/><path d="M8 8h7M12.5 8v2.4M14.5 8v1.8" stroke="#8d6a00" stroke-width="1.3"/>';
  const SHIELD_OK = '<path d="M8 1l5.8 2.1v4.4c0 3.5-2.4 6.2-5.8 7.5-3.4-1.3-5.8-4-5.8-7.5V3.1z" fill="#2c9a45" stroke="#17672b" stroke-width=".6"/><path d="M5.2 8.1l2 2 3.7-4" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  const SHIELD_BAD = '<path d="M8 1l5.8 2.1v4.4c0 3.5-2.4 6.2-5.8 7.5-3.4-1.3-5.8-4-5.8-7.5V3.1z" fill="#d13438" stroke="#8f1d20" stroke-width=".6"/><path d="M5.7 5.7l4.6 4.6M10.3 5.7l-4.6 4.6" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>';
  const NET = '<rect x=".8" y="1.6" width="8" height="6" rx=".5" fill="#e3e9ef" stroke="#56636f" stroke-width=".6"/><rect x="1.6" y="2.4" width="6.4" height="4.4" fill="#3f9be8"/><rect x="7.2" y="8.2" width="8" height="6" rx=".5" fill="#e3e9ef" stroke="#56636f" stroke-width=".6"/><rect x="8" y="9" width="6.4" height="4.4" fill="#3f9be8"/><path d="M4.8 7.6v3.6h2.4" stroke="#56636f" stroke-width=".7" fill="none"/>';
  const PROG = '<rect x="1.5" y="2.5" width="13" height="11" rx=".8" fill="#fff" stroke="#56636f" stroke-width=".7"/><rect x="1.5" y="2.5" width="13" height="2.6" fill="#2f6fbf"/><path d="M4 7.5l2 1.6-2 1.6M7.5 11h3.5" stroke="#2f6fbf" stroke-width="1" fill="none" stroke-linecap="round"/>';
  const GEAR = '<path d="M8 1.6v2.2M8 12.2v2.2M1.6 8h2.2M12.2 8h2.2M3.5 3.5l1.6 1.6M10.9 10.9l1.6 1.6M3.5 12.5l1.6-1.6M10.9 5.1l1.6-1.6" stroke="#56636f" stroke-width="1.7"/><circle cx="8" cy="8" r="4.4" fill="#8a96a3" stroke="#56636f" stroke-width=".6"/><circle cx="8" cy="8" r="1.7" fill="#fff"/>';
  const DOC = '<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#56636f" stroke-width=".7"/><path d="M10 1.5v3h3" fill="none" stroke="#56636f" stroke-width=".7"/><path d="M5 7h6M5 9h6M5 11h4" stroke="#4f86cf" stroke-width=".8"/>';
  const ACT = '<circle cx="6" cy="6.5" r="4.6" fill="#33a548" stroke="#1d7a30" stroke-width=".6"/><path d="M3.8 6.6l1.6 1.6 3-3.2" stroke="#fff" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="11" cy="10.5" r="4" fill="#d9352f" stroke="#a11d18" stroke-width=".6"/><path d="M8.8 10.5h4.4" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>';
  const STAR = '<path d="M12.6.6l.95 2 2.15.25-1.6 1.45.45 2.1-1.95-1.1-1.95 1.1.45-2.1-1.6-1.45 2.15-.25z" fill="#f7b500" stroke="#a87800" stroke-width=".45"/>';
  const FUNNEL = '<path d="M1.5 2.5h13l-5 6v4.8l-3 1.7V8.5z" fill="#fff" stroke="#56636f" stroke-linejoin="round"/><path d="M3.5 3.5h9" stroke="#4f86cf"/>';
  const circ = (fill, line, mark) => svg(`<circle cx="8" cy="8" r="6.6" fill="${fill}" stroke="${line}" stroke-width=".8"/>${mark}`);
  const CHECK = '<path d="M4.8 8.2l2.2 2.2 4.3-4.6" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  const BAR = '<path d="M4.6 8h6.8" stroke="#fff" stroke-width="2" stroke-linecap="round"/>';
  const RI = { allow: circ('#33a548', '#1d7a30', CHECK), block: circ('#d9352f', '#a11d18', BAR), allowOff: circ('#bdbdbd', '#8c8c8c', CHECK), blockOff: circ('#bdbdbd', '#8c8c8c', BAR) };
  const ruleIcon = r => r.enabled ? (r.action === 'Block' ? RI.block : RI.allow) : (r.action === 'Block' ? RI.blockOff : RI.allowOff);
  const IC = {
    root: svg(ROOT),
    in: svg(`<g transform="translate(5.4 1.7) scale(.66)">${WALL}</g><path d="M.8 8h4.6" stroke="#1565c0" stroke-width="1.8"/><path d="M4.4 4.9L7.6 8l-3.2 3.1z" fill="#1565c0"/>`),
    out: svg(`<g transform="translate(-.6 1.7) scale(.66)">${WALL}</g><path d="M8.6 8h4" stroke="#1565c0" stroke-width="1.8"/><path d="M12 4.9L15.2 8 12 11.1z" fill="#1565c0"/>`),
    csr: svg(`<g transform="scale(.8)">${WALL}</g><rect x="8.5" y="9" width="6.5" height="5.5" rx=".6" fill="#f2b700" stroke="#8d6a00" stroke-width=".6"/><path d="M9.9 9V7.4a1.85 1.85 0 0 1 3.7 0V9" fill="none" stroke="#6b6b6b" stroke-width="1.1"/>`),
    mon: svg(MON), wall: svg(WALL), sa: svg(KEY),
    shOk: svg(SHIELD_OK), shBad: svg(SHIELD_BAD),
    info: svg('<circle cx="8" cy="8" r="7" fill="#0067c0"/><circle cx="8" cy="4.8" r="1" fill="#fff"/><path d="M8 7v5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'),
    newrule: svg(`<g transform="translate(0 2.2) scale(.8)">${WALL}</g>${STAR}`),
    filter: svg(FUNNEL),
    unfilter: svg(FUNNEL + '<path d="M10.5 10.5l4 4M14.5 10.5l-4 4" stroke="#d13438" stroke-width="1.6"/>'),
    enable: RI.allow, disable: RI.allowOff,
    cut: svg('<circle cx="4.5" cy="12" r="2.2" fill="none" stroke="#2f6fbf" stroke-width="1.2"/><circle cx="11.5" cy="12" r="2.2" fill="none" stroke="#2f6fbf" stroke-width="1.2"/><path d="M5.8 10.3L11 2M10.2 10.3L5 2" stroke="#56636f" stroke-width="1.2"/>'),
    copy: svg('<rect x="2" y="1.5" width="8" height="10" fill="#fff" stroke="#56636f"/><rect x="6" y="4.5" width="8" height="10" fill="#fff" stroke="#56636f"/><path d="M7.8 7.5h4.4M7.8 9.5h4.4M7.8 11.5h3" stroke="#4f86cf"/>'),
    paste: svg('<rect x="2.5" y="2.5" width="9" height="12" rx=".8" fill="#c98c3c" stroke="#7a521c" stroke-width=".7"/><rect x="5" y="1.3" width="4" height="2.4" rx=".5" fill="#e3e9ef" stroke="#56636f" stroke-width=".6"/><rect x="7" y="6" width="7.5" height="9" fill="#fff" stroke="#56636f" stroke-width=".7"/><path d="M8.5 8.5h4.5M8.5 10.5h4.5M8.5 12.5h3" stroke="#4f86cf" stroke-width=".8"/>'),
  };
  const BIG = { root: big(ROOT), rule: big(WALL), mon: big(MON), shield: big(SHIELD_OK), shieldBad: big(SHIELD_BAD), net: big(NET), prog: big(PROG), gear: big(GEAR), doc: big(DOC), act: big(ACT), globe: big(GLOBE_FULL) };
  const TI = { // toolbar (same drawings as ADUC's toolbar)
    back: svg('<path d="M13.2 8H3.6M7.4 4.1L3.5 8l3.9 3.9" stroke="#2364aa" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    fwd: svg('<path d="M2.8 8h9.6M8.6 4.1L12.5 8l-3.9 3.9" stroke="#2364aa" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    up: svg('<path d="M1 3.2c0-.4.3-.7.7-.7h4.1l1.4 1.5h7.1c.4 0 .7.3.7.7v8.6c0 .4-.3.7-.7.7H1.7c-.4 0-.7-.3-.7-.7z" fill="#dfa52c"/><path d="M1 5.8h14v7.5c0 .4-.3.7-.7.7H1.7c-.4 0-.7-.3-.7-.7z" fill="#ffd45e"/><path d="M11.4 13V6.6M8.8 9l2.6-2.6L14 9" stroke="#1f7a33" stroke-width="1.5" fill="none"/>'),
    tree: svg('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#56636f"/><rect x="1.5" y="2.5" width="13" height="2.2" fill="#4f86cf"/><rect x="2.6" y="5.6" width="3.8" height="7" fill="#cfe2f7"/><path d="M3.3 7h2.4M3.3 8.6h2.4M3.3 10.2h2.4" stroke="#4f86cf" stroke-width=".7"/>'),
    delete: svg('<path d="M4 4l8 8M12 4l-8 8" stroke="#d13438" stroke-width="2.3" stroke-linecap="round"/>'),
    props: svg('<rect x="3" y="1.5" width="10" height="13" fill="#fff" stroke="#56636f"/><path d="M5 4.5h6M5 7h6M5 9.5h6M5 12h3.5" stroke="#4f86cf"/>'),
    refresh: svg('<path d="M13 8.2a5 5 0 1 1-1.6-3.8" stroke="#1f7a33" stroke-width="1.6" fill="none"/><path d="M12.8 1.6v3.6H9.2" fill="none" stroke="#1f7a33" stroke-width="1.6"/>'),
    export: svg('<rect x="2" y="1.5" width="9" height="13" fill="#fff" stroke="#56636f"/><path d="M4 4.5h5M4 7h5M4 9.5h2.5" stroke="#97a3ae"/><path d="M7.5 11.3h6.6M12 8.9l2.4 2.4-2.4 2.4" stroke="#1f7a33" stroke-width="1.4" fill="none"/>'),
    help: svg('<rect x="2.5" y="1.5" width="11" height="13" rx="1" fill="#2f6fbf"/><path d="M6 6.2a2 2 0 1 1 2.7 1.9c-.5.2-.7.5-.7 1v.6" stroke="#fff" stroke-width="1.3" fill="none"/><circle cx="8" cy="11.7" r=".85" fill="#fff"/>'),
    actpane: svg('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#56636f"/><rect x="1.5" y="2.5" width="13" height="2.2" fill="#4f86cf"/><rect x="9.6" y="5.6" width="3.8" height="7" fill="#cfe2f7"/><path d="M10.3 7h2.4M10.3 8.6h2.4M10.3 10.2h2.4" stroke="#4f86cf" stroke-width=".7"/>'),
  };
  const MBI = { // message box icons
    err: svg('<circle cx="16" cy="16" r="14" fill="#d13438"/><path d="M11 11l10 10M21 11L11 21" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>', 32),
    warn: svg('<path d="M16 3.5L29.5 27.5h-27z" fill="#ffc83d" stroke="#b38600" stroke-linejoin="round"/><path d="M16 11.5v8.5" stroke="#1b1b1b" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="23.6" r="1.6" fill="#1b1b1b"/>', 32),
    info: svg('<circle cx="16" cy="16" r="14" fill="#0067c0"/><circle cx="16" cy="9.6" r="1.9" fill="#fff"/><path d="M16 14v10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>', 32),
  };
  const CHEV_R = svg('<path d="M6 4l4 4-4 4" stroke="currentColor" fill="none" stroke-width="1.1"/>');
  const CHEV_D = svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.1"/>');
  const CHEV_U = svg('<path d="M4 10l4-4 4 4" stroke="currentColor" fill="none" stroke-width="1.3"/>');
  const SA_UP = svg('<path d="M4 10l4-4 4 4" stroke="currentColor" fill="none"/>'), SA_DN = svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none"/>');
  const XSVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M.8.8l8.4 8.4M9.2.8L.8 9.2" stroke="currentColor" stroke-width="1"/></svg>';
  const APP_ICON = '<svg viewBox="0 0 32 32"><rect x="6" y="4" width="23" height="19" rx="1" fill="#d4622e" stroke="#8a3a15"/><path d="M6 10.3h23M6 16.6h23M13.5 4v6.3M21.5 4v6.3M9.5 10.3v6.3M17.5 10.3v6.3M25.5 10.3v6.3M13.5 16.6V23M21.5 16.6V23" stroke="#f6d2b8" stroke-width="1.2"/><circle cx="10.5" cy="21.5" r="8" fill="#2f86de" stroke="#174f93"/><path d="M5 18.5c1.8 1 3.5.6 4.6-.8 1 1.4 2.5 1.9 4.2 1.5l1.1 2.4c-1.3.6-2.1 1.9-1.7 3.4M6.2 25.2c1-1 2.3-1.1 3.4-.4" stroke="#8fe07c" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';

  // ---------- the console tree ----------
  const NODES = {
    root: { name: 'Windows Defender Firewall with Advanced Security on Local Computer', icon: IC.root, kids: ['in', 'out', 'csr', 'mon'] },
    in: { name: 'Inbound Rules', icon: IC.in, parent: 'root' },
    out: { name: 'Outbound Rules', icon: IC.out, parent: 'root' },
    csr: { name: 'Connection Security Rules', icon: IC.csr, parent: 'root' },
    mon: { name: 'Monitoring', icon: IC.mon, parent: 'root', kids: ['mfw', 'mcsr', 'msa'] },
    mfw: { name: 'Firewall', icon: IC.wall, parent: 'mon' },
    mcsr: { name: 'Connection Security Rules', icon: IC.csr, parent: 'mon' },
    msa: { name: 'Security Associations', icon: IC.sa, parent: 'mon', kids: ['mmm', 'mqm'] },
    mmm: { name: 'Main Mode', icon: IC.sa, parent: 'msa' },
    mqm: { name: 'Quick Mode', icon: IC.sa, parent: 'msa' },
  };
  const LISTS = new Set(['in', 'out', 'csr', 'mfw', 'mcsr', 'msa', 'mmm', 'mqm']);
  const isRules = k => k === 'in' || k === 'out';

  // ---------- rule fields <-> what the console shows ----------
  const PROTOS = [['Any', ''], ['Custom', ''], ['HOPOPT', '0'], ['ICMPv4', '1'], ['IGMP', '2'], ['TCP', '6'], ['UDP', '17'], ['IPv6', '41'], ['IPv6-Route', '43'], ['IPv6-Frag', '44'],
    ['GRE', '47'], ['ICMPv6', '58'], ['IPv6-NoNxt', '59'], ['IPv6-Opts', '60'], ['VRRP', '112'], ['PGM', '113'], ['L2TP', '115']];
  // "Predefined set of computers" in the IP Address box, stored as the same keywords New-NetFirewallRule uses.
  const PRESETS = [['Default gateway', 'DefaultGateway'], ['WINS servers', 'WINS'], ['DHCP servers', 'DHCP'], ['DNS servers', 'DNS'], ['Local subnet', 'LocalSubnet'],
    ['Intranet', 'Intranet'], ['Remote corporate network', 'IntranetRemoteAccess'], ['Internet', 'Internet']];
  const preset = t => PRESETS.find(x => x[1].toLowerCase() === String(t).toLowerCase()) || null;
  const toks = spec => String(spec == null ? 'Any' : spec).split(',').map(s => s.trim()).filter(s => s && !/^any$/i.test(s));
  const addrText = spec => { const t = toks(spec); return t.length ? t.map(x => (preset(x) || [x])[0]).join(', ') : 'Any'; };
  const PROFS = ['Domain', 'Private', 'Public'];
  const profsOf = p => (!p || /^\s*(all|any)\s*$/i.test(p)) ? PROFS.slice() : PROFS.filter(x => String(p).split(',').map(s => s.trim().toLowerCase()).includes(x.toLowerCase()));
  const profStr = list => list.length === 3 ? 'All' : list.join(', ');
  function validPorts(s) {
    const parts = String(s).split(',').map(x => x.trim());
    if (!parts.length || parts.some(p => !p)) return false;
    return parts.every(p => { const m = p.match(/^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/); if (!m) return false; const a = +m[1], b = m[2] == null ? a : +m[2]; return a <= 65535 && b <= 65535 && a <= b; });
  }
  const normPorts = s => String(s).split(',').map(x => x.trim().replace(/\s*-\s*/, '-')).filter(Boolean).join(', ');
  const SPECIAL_PORTS = ['RPC Dynamic Ports', 'RPC Endpoint Mapper', 'IPHTTPS', 'Edge Traversal', 'PlayTo Discovery'];
  function portOpts(which, dir, cur) {
    let o = which === 'local' && dir === 'in' ? ['All Ports', 'Specific Ports', 'RPC Dynamic Ports', 'RPC Endpoint Mapper', 'IPHTTPS', 'Edge Traversal', 'PlayTo Discovery']
      : which === 'remote' && dir === 'out' ? ['All Ports', 'Specific Ports', 'IPHTTPS'] : ['All Ports', 'Specific Ports'];
    if (cur && SPECIAL_PORTS.includes(cur) && !o.includes(cur)) o = o.concat(cur);
    return o;
  }
  const portUI = (v, opts) => { v = String(v == null ? 'Any' : v); if (/^any$/i.test(v)) return ['All Ports', '']; if (opts.includes(v)) return [v, '']; return ['Specific Ports', v]; };
  function protoUI(p) {
    p = String(p == null ? 'Any' : p);
    const byName = PROTOS.find(x => x[0].toLowerCase() === p.toLowerCase() && x[0] !== 'Custom');
    if (byName) return [byName[0], byName[1]];
    const byNum = PROTOS.find(x => x[1] !== '' && x[1] === p);
    if (byNum) return [byNum[0], byNum[1]];
    return /^\d+$/.test(p) ? ['Custom', p] : ['Any', ''];
  }
  function ip4(s) { const m = String(s).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; }
  const ipStr = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const PORT_ERR = 'The port number is not valid. Specify a port number from 0 to 65535, a range of ports such as 5000-5010, or a list of ports separated by commas.';
  const ADDR_EMPTY = 'You must add at least one IP address, or select Any IP address.';

  let uid = 0;
  function mount(root, ctx) {
    const w = () => ctx.world();
    const help = () => { if (ctx.help) ctx.help('firewall'); };
    const S = {
      at: 'root', open: new Set(['root', 'mon']), sel: new Set(), anchor: null, focusKey: null, pane: 'tree', items: [], shown: null,
      sort: {}, cols: {}, filt: { in: {}, out: {} }, tree: true, act: true, treeW: 270, actW: 210,
      back: [], fwd: [], fold: new Set(), ovFold: new Set(), clip: null, actSecs: [],
    };
    root.innerHTML = `<div class="mmc wf" tabindex="-1">
      <div class="mmc-menubar" role="menubar">${[['file', 'File'], ['action', 'Action'], ['view', 'View'], ['help', 'Help']].map(([k, l]) => `<button class="mb" data-mb="${k}" role="menuitem">${l}</button>`).join('')}</div>
      <div class="mmc-tools" role="toolbar">${[['back', 'Back'], ['fwd', 'Forward'], '|', ['up', 'Up one level'], ['tree', 'Show/Hide Console Tree'], '|',
        ['delete', 'Delete'], ['props', 'Properties'], ['refresh', 'Refresh'], ['export', 'Export List'], '|', ['help', 'Help'], ['actpane', 'Show/Hide Action Pane']]
        .map(t => t === '|' ? '<span class="tsep"></span>' : `<button class="tbtn" data-t="${t[0]}" title="${esc(t[1])}" aria-label="${esc(t[1])}">${TI[t[0]]}</button>`).join('')}</div>
      <div class="mmc-main">
        <div class="mmc-tree" tabindex="0" role="tree" aria-label="Console tree"></div>
        <div class="mmc-split" aria-hidden="true"></div>
        <div class="mmc-res"><div class="mmc-desc"></div><div class="mmc-lv" tabindex="0" role="grid" aria-label="Details"></div><div class="wf-ov" hidden></div></div>
        <div class="wf-asplit" aria-hidden="true"></div>
        <div class="wf-act" role="region" aria-label="Actions"></div>
      </div>
      <div class="mmc-status"><span></span></div>
    </div>`;
    const $ = s => root.querySelector(s);
    const mmc = $('.mmc'), treeEl = $('.mmc-tree'), lv = $('.mmc-lv'), ov = $('.wf-ov'), actEl = $('.wf-act'), mainEl = $('.mmc-main');
    const menus = document.createElement('div'); menus.className = 'xmenus'; document.body.appendChild(menus); // real Win32 menus float above every window

    // ---------- columns and rows ----------
    const COLS = {
      rules: [['Name', 290, r => r.name], ['Group', 200, r => r.group || ''], ['Profile', 64, r => r.profile || 'All'], ['Enabled', 58, r => r.enabled ? 'Yes' : 'No'],
        ['Action', 56, r => r.action], ['Override', 62, () => 'No'], ['Program', 210, r => r.program || 'Any'], ['Local Address', 96, r => addrText(r.localAddr)],
        ['Remote Address', 112, r => addrText(r.remoteAddr)], ['Protocol', 64, r => r.protocol || 'Any'], ['Local Port', 84, r => r.localPort || 'Any'], ['Remote Port', 84, r => r.remotePort || 'Any']],
      mfw: [['Name', 290, r => r.name], ['Direction', 70, r => r.dir === 'in' ? 'Inbound' : 'Outbound'], ['Profile', 64, r => r.profile || 'All'], ['Action', 56, r => r.action],
        ['Override', 62, () => 'No'], ['Program', 210, r => r.program || 'Any'], ['Local Address', 96, r => addrText(r.localAddr)], ['Remote Address', 112, r => addrText(r.remoteAddr)],
        ['Protocol', 64, r => r.protocol || 'Any'], ['Local Port', 84, r => r.localPort || 'Any'], ['Remote Port', 84, r => r.remotePort || 'Any']],
      csr: [['Name', 220], ['Enabled', 64], ['Endpoint 1', 110], ['Endpoint 2', 110], ['Authentication mode', 140], ['Authentication method', 150], ['Endpoint 1 port', 100], ['Endpoint 2 port', 100], ['Protocol', 70]],
      mcsr: [['Name', 220], ['Endpoint 1', 110], ['Endpoint 2', 110], ['Authentication mode', 140], ['1st Authentication Method', 170], ['2nd Authentication Method', 170], ['Protocol', 70]],
      msa: [['Name', 260]],
      mmm: [['Local Address', 120], ['Remote Address', 120], ['1st Authentication Method', 170], ['1st Authentication Local ID', 170], ['1st Authentication Remote ID', 180], ['Encryption', 90], ['Integrity', 90], ['Key Exchange', 110]],
      mqm: [['Local Address', 120], ['Remote Address', 120], ['Local Port', 80], ['Remote Port', 80], ['Protocol', 70], ['AH Integrity', 90], ['ESP Integrity', 90], ['ESP Confidentiality', 120]],
    };
    const colsOf = k => COLS[isRules(k) ? 'rules' : k];
    const widths = k => S.cols[k] || (S.cols[k] = colsOf(k).map(c => c[1]));
    function passes(r, f) {
      if (f.profile && !profsOf(r.profile).includes(f.profile)) return false;
      if (f.state === 'enabled' && !r.enabled) return false;
      if (f.state === 'disabled' && r.enabled) return false;
      if (f.group != null && (r.group || '') !== f.group) return false;
      return true;
    }
    function items(k) {
      const W = w();
      let rs;
      if (isRules(k)) rs = W.fw.rules.filter(r => r.dir === k && passes(r, S.filt[k]));
      else if (k === 'mfw') rs = W.fw.rules.filter(r => r.enabled && profsOf(r.profile).includes('Domain')); // active now: enabled, and the Domain profile is the active one
      else return [];
      const cols = colsOf(k), so = S.sort[k], c = so ? so.col : 0, d = so ? so.dir : 1;
      return rs.map(r => ({ key: r.id, r, cells: cols.map(x => String(x[2](r))) })).sort((a, b) => d * (cmp(a.cells[c], b.cells[c]) || cmp(a.cells[0], b.cells[0])));
    }
    function listHTML(k, its) {
      const cols = colsOf(k), ws = widths(k), so = S.sort[k];
      const head = cols.map((c, i) => `<th data-col="${i}" style="width:${ws[i]}px"><span class="th">${esc(c[0])}</span>${so && so.col === i ? `<i class="sa">${so.dir > 0 ? SA_UP : SA_DN}</i>` : ''}<span class="rz" data-rz="${i}"></span></th>`).join('');
      const rows = its.map(it => `<tr data-k="${enc(it.key)}" class="${S.sel.has(it.key) ? 'sel' : ''}${S.focusKey === it.key ? ' fk' : ''}${it.r.enabled ? '' : ' wf-off'}" role="row">${it.cells.map((c, i) => i === 0
        ? `<td><span class="nm"><i class="ic">${ruleIcon(it.r)}</i><span>${esc(c)}</span></span></td>` : `<td>${esc(c)}</td>`).join('')}<td class="fill"></td></tr>`).join('');
      return `<table style="min-width:${ws.reduce((a, b) => a + b, 0) + 20}px"><thead><tr>${head}<th class="fill"></th></tr></thead><tbody>${rows}</tbody></table>${its.length ? '' : '<p class="empty">There are no items to show in this view.</p>'}`;
    }
    function treeHTML() {
      let h = '';
      const walk = (k, d) => {
        const n = NODES[k], ks = n.kids || [], op = S.open.has(k), cur = k === S.at;
        h += `<div class="tn${cur ? ' sel' : ''}" role="treeitem" aria-selected="${cur}"${ks.length ? ` aria-expanded="${op}"` : ''} data-k="${k}" style="--d:${d}"><span class="tw" data-tw="1">${ks.length ? (op ? CHEV_D : CHEV_R) : ''}</span><i class="ic">${n.icon}</i><span class="tl">${esc(n.name)}</span></div>`;
        if (op) ks.forEach(x => walk(x, d + 1));
      };
      walk('root', 0);
      return h;
    }

    // ---------- the overview pages (root and Monitoring) ----------
    function section(key, title, body) {
      const f = S.ovFold.has(key);
      return `<div class="wf-sec${f ? ' fold' : ''}"><button class="wf-sh" data-ovf="${key}" aria-expanded="${!f}"><span>${title}</span><i class="wf-shc" title="${f ? 'Expand' : 'Collapse'}">${f ? CHEV_D : CHEV_U}</i></button><div class="wf-sb">${body}</div></div>`;
    }
    function profLines(p) {
      if (p.on === false) return `<div class="wf-li"><i class="ic">${IC.shBad}</i><span>Windows Defender Firewall is off.</span></div>`;
      return [[true, 'Windows Defender Firewall is on.'],
        [p.inbound !== 'Allow', p.inbound === 'Allow' ? 'Inbound connections that do not match a rule are allowed.' : 'Inbound connections that do not match a rule are blocked.'],
        [true, p.outbound === 'Block' ? 'Outbound connections that do not match a rule are blocked.' : 'Outbound connections that do not match a rule are allowed.']]
        .map(([ok, t]) => `<div class="wf-li"><i class="ic">${ok ? IC.shOk : IC.shBad}</i><span>${t}</span></div>`).join('');
    }
    const link = (go, text) => `<a class="wf-a" data-go="${go}" tabindex="0" role="link">${text}</a>`;
    function overviewHTML() {
      const P = w().fw.profiles || {};
      const prof = (n, head) => `<div class="wf-prof"><b>${head}</b>${profLines(P[n] || {})}</div>`;
      return `<div class="wf-ovt"><i class="ic big">${BIG.root}</i><b>Windows Defender Firewall with Advanced Security on Local Computer</b></div>
        <p class="wf-intro">Windows Defender Firewall with Advanced Security provides network security for Windows computers.</p>`
        + section('ov', 'Overview', prof('Domain', 'Domain Profile is Active') + prof('Private', 'Private Profile') + prof('Public', 'Public Profile') + `<p class="wf-pl">${link('fwprops', 'Windows Defender Firewall Properties')}</p>`)
        + section('gs', 'Getting Started', `<div class="wf-gs">
          <h4>Authenticate communications between computers</h4>
          <p>Create connection security rules to specify how and when connections between computers are authenticated and protected by using Internet Protocol security (IPsec).</p>
          <p class="wf-ll">${link('csr', 'Connection Security Rules')}</p>
          <h4>View and create firewall rules</h4>
          <p>Create firewall rules to allow or block connections to specified programs or ports. You can also allow a connection only if it is authenticated, or if it comes from an authorized user, group, or computer. By default, inbound connections are blocked unless they match a rule that allows them, and outbound connections are allowed unless they match a rule that blocks them.</p>
          <p class="wf-ll">${link('in', 'Inbound Rules')}</p><p class="wf-ll">${link('out', 'Outbound Rules')}</p>
          <h4>View current firewall and IPsec policy and activity</h4>
          <p>View information about currently applied firewall and connection security rules and security associations for active network connections.</p>
          <p class="wf-ll">${link('mon', 'Monitoring')}</p></div>`)
        + section('rs', 'Resources', `<p class="wf-ll">${link('help', 'Getting started')}</p><p class="wf-ll">${link('help', 'Diagnostics and troubleshooting')}</p><p class="wf-ll">${link('help', 'Documentation overview')}</p>`);
    }
    function monHTML() {
      const P = (w().fw.profiles || {}).Domain || {};
      const kv = rows => `<div class="wf-kv">${rows.map(([k, v]) => `<span>${k}</span><span>${esc(v)}</span>`).join('')}</div>`;
      return `<div class="wf-ovt"><i class="ic big">${BIG.mon}</i><b>Monitoring</b></div><p class="wf-intro"><b>Domain Profile is Active</b></p>`
        + section('mfs', 'Firewall State', profLines(P) + `<p class="wf-pl">${link('mfw', 'View active firewall rules')}</p>`)
        + section('mgs', 'General Settings', kv([['Display a notification when a program is blocked:', 'No'], ['Apply local firewall rules:', 'Yes'], ['Apply local connection security rules:', 'Yes']]))
        + section('mls', 'Logging Settings', kv([['File name:', '%systemroot%\\system32\\LogFiles\\Firewall\\pfirewall.log'], ['File maximum size (KB):', '4096'], ['Log dropped packets:', 'No'], ['Log successful connections:', 'No']]))
        + section('man', 'Active Networks', kv([['Domain:', 'mochi.local'], ['Interface:', 'Ethernet']]));
    }

    // ---------- the Actions pane ----------
    function renderAct() {
      const secs = [{ key: 'n:' + S.at, title: NODES[S.at].name, items: nodeItems(S.at), tg: { node: S.at } }];
      const rs = selRules();
      if (rs.length) secs.push({ key: 'sel', title: rs.length === 1 ? rs[0].name : 'Selected Items', items: isRules(S.at) ? ruleItems(rs) : [{ id: 'help', label: 'Help', icon: TI.help }], tg: { rules: rs } });
      secs.forEach(s => { s.items = s.items.filter(it => !it.sep); });
      S.actSecs = secs;
      const st = actEl.scrollTop;
      actEl.innerHTML = `<div class="wf-ah">Actions</div>` + secs.map((s, si) => {
        const f = S.fold.has(s.key);
        return `<div class="wf-as${f ? ' fold' : ''}"><button class="wf-ash" data-fold="${esc(s.key)}" aria-expanded="${!f}" title="${esc(s.title)}"><span>${esc(s.title)}</span><i>${f ? CHEV_D : CHEV_U}</i></button>
          <div class="wf-asb">${s.items.map((it, i) => `<button class="wf-ai" data-s="${si}" data-i="${i}"${it.dis ? ' disabled' : ''}${it.sub ? ' aria-haspopup="menu"' : ''}><i class="ic">${it.icon || ''}</i><span>${esc(it.label)}</span>${it.sub ? `<i class="wf-aa">${svg('<path d="M6 4.5L10 8l-4 3.5z" fill="currentColor"/>')}</i>` : ''}</button>`).join('')}</div></div>`;
      }).join('');
      actEl.scrollTop = st;
    }

    // ---------- render ----------
    function render() {
      const W = w(); if (!W || !W.fw) return;
      if (!NODES[S.at]) S.at = 'root';
      const k = S.at, moved = S.shown !== k; S.shown = k;
      const its = LISTS.has(k) ? items(k) : [];
      S.items = its;
      for (const id of [...S.sel]) if (!its.some(i => i.key === id)) S.sel.delete(id);
      if (S.focusKey && !its.some(i => i.key === S.focusKey)) S.focusKey = null;
      const ts = treeEl.scrollTop; treeEl.innerHTML = treeHTML(); treeEl.scrollTop = ts;
      if (LISTS.has(k)) {
        const ls = moved ? 0 : lv.scrollTop, lx = moved ? 0 : lv.scrollLeft;
        lv.innerHTML = listHTML(k, its); lv.hidden = false; ov.hidden = true; ov.innerHTML = '';
        lv.scrollTop = ls; lv.scrollLeft = lx;
      } else {
        const os = moved ? 0 : ov.scrollTop;
        ov.innerHTML = k === 'root' ? overviewHTML() : monHTML(); ov.hidden = false; lv.hidden = true; lv.innerHTML = '';
        ov.scrollTop = os;
      }
      const f = S.filt[k] || {}, fl = [f.profile && `${f.profile} Profile`, f.state && (f.state === 'enabled' ? 'Enabled' : 'Disabled'), f.group != null && f.group].filter(Boolean);
      const desc = $('.mmc-desc');
      desc.hidden = !LISTS.has(k);
      desc.innerHTML = `<span class="dn">${esc(NODES[k].name)}</span>${fl.length ? `<span class="dc">Filtered by: ${esc(fl.join(', '))}</span>` : ''}`;
      mainEl.classList.toggle('notree', !S.tree);
      mmc.classList.toggle('noact', !S.act);
      treeEl.style.width = S.treeW + 'px'; actEl.style.width = S.actW + 'px';
      renderAct();
      tools();
    }
    function look() { if (isRules(S.at)) SEC.read(w(), 'fw:list:' + S.at, 'gui'); } // the "checked your work" look
    function go(k, opt) {
      opt = opt || {};
      if (!NODES[k]) return;
      if (k !== S.at && opt.hist !== false) { S.back.push(S.at); if (S.back.length > 50) S.back.shift(); S.fwd = []; }
      if (k !== S.at) { S.sel.clear(); S.anchor = S.focusKey = null; }
      S.at = k;
      let p = NODES[k].parent; while (p) { S.open.add(p); p = NODES[p].parent; }
      if (!opt.quiet) look();
      render();
    }
    function refresh() { look(); render(); }
    function changed() { if (ctx.changed) ctx.changed(); render(); }

    // What the toolbar, the Action menu and the Actions pane work on.
    const selRules = () => (isRules(S.at) || S.at === 'mfw') ? [...S.sel].map(id => SEC.fwRule(w(), id)).filter(Boolean) : [];
    const editRules = () => isRules(S.at) ? selRules().filter(r => r.dir === S.at) : [];
    function tools() {
      const rs = S.pane === 'list' ? editRules() : [];
      const st = { back: S.back.length > 0, fwd: S.fwd.length > 0, up: !!NODES[S.at].parent, tree: true, delete: rs.length > 0,
        props: rs.length === 1 || (S.at === 'root' && !(S.pane === 'list' && S.sel.size)), refresh: true, export: false, help: true, actpane: true };
      root.querySelectorAll('.mmc-tools [data-t]').forEach(b => { b.disabled = !st[b.dataset.t]; });
    }

    // ---------- menus: the menu bar, right-click menus and the Actions pane's sub-menus ----------
    const SEP = { sep: true };
    let MS = null;
    function closeMenus() { menus.innerHTML = ''; MS = null; root.querySelectorAll('.mb.on, .tn.ctx, .wf-ai.on').forEach(b => b.classList.remove('on', 'ctx')); }
    function menuPanel(list, x, y, level) {
      const el = document.createElement('div');
      el.className = 'xm'; el.setAttribute('role', 'menu'); el.tabIndex = -1;
      el.innerHTML = list.map((it, i) => it.sep ? '<div class="xms" role="separator"></div>' : `<button class="xmi" role="menuitem" data-i="${i}"${it.dis ? ' disabled aria-disabled="true"' : ''}><span class="xck">${it.check ? '&#9679;' : ''}</span><span class="xml">${esc(it.label)}</span><span class="xma">${it.sub ? CHEV_R : ''}</span></button>`).join('');
      el._list = list; el._level = level;
      menus.appendChild(el);
      el.style.left = clamp(x, 2, innerWidth - el.offsetWidth - 2) + 'px';
      el.style.top = clamp(y, 2, innerHeight - el.offsetHeight - 2) + 'px';
      return el;
    }
    function openMenu(list, x, y, tg, bar) {
      closeMenus();
      MS = { levels: [], bar: bar || null, tg };
      const p = menuPanel(list, x, y, 0); MS.levels.push(p);
      if (bar) { const b = root.querySelector(`.mb[data-mb="${bar}"]`); if (b) b.classList.add('on'); }
      p.focus();
      return p;
    }
    function closeLevels(n) { while (MS && MS.levels.length > n) MS.levels.pop().remove(); }
    function openSub(btn) {
      const panel = btn.closest('.xm'), lvl = panel._level, it = panel._list[+btn.dataset.i];
      closeLevels(lvl + 1);
      if (!it || !it.sub || btn.disabled) return null;
      const b = btn.getBoundingClientRect();
      const p = menuPanel(it.sub, b.right - 3, b.top - 4, lvl + 1);
      if (b.right + p.offsetWidth > innerWidth) p.style.left = Math.max(2, b.left - p.offsetWidth + 3) + 'px';
      MS.levels.push(p);
      return p;
    }
    function pickMenu(btn) {
      const it = btn.closest('.xm')._list[+btn.dataset.i];
      if (!it || btn.disabled) return;
      if (it.sub) { const p = openSub(btn); if (p) { const f = p.querySelector('.xmi:not([disabled])'); if (f) f.focus(); } return; }
      const tg = MS && MS.tg; closeMenus();
      if (it.id) run(it.id, tg);
    }
    const viewSub = () => [{ label: 'Add/Remove Columns...', dis: true }, SEP, { label: 'Large Icons', dis: true }, { label: 'Small Icons', dis: true }, { label: 'List', dis: true }, { label: 'Detail', check: true }, SEP, { label: 'Customize...', dis: true }];
    function barItems(key) {
      if (key === 'file') return [{ label: 'New', dis: true }, { label: 'Open...', dis: true }, { label: 'Save', dis: true }, { label: 'Save As...', dis: true }, SEP, { label: 'Add/Remove Snap-in...', dis: true }, { label: 'Options...', dis: true }, SEP, { label: '1 C:\\Windows\\system32\\WF.msc', dis: true }, SEP, { id: 'exit', label: 'Exit' }];
      if (key === 'action') return actionMenu().list;
      if (key === 'view') return viewSub().concat([SEP, { id: 'tree', label: 'Console Tree', check: S.tree }, { id: 'actpane', label: 'Action Pane', check: S.act }]);
      return [{ id: 'help', label: 'Help Topics' }, { label: 'TechCenter Web Site', dis: true }, SEP, { id: 'about', label: 'About Microsoft Management Console...' }, { id: 'about', label: `About ${TITLE}...` }];
    }
    function openBar(key) {
      const br = root.querySelector(`.mb[data-mb="${key}"]`).getBoundingClientRect();
      openMenu(barItems(key), br.left, br.bottom, key === 'action' ? actionMenu().tg : { node: S.at }, key);
    }
    function actionMenu() {
      const rs = S.pane === 'list' ? selRules() : [];
      if (rs.length && isRules(S.at)) return { list: ruleItems(rs), tg: { rules: rs } };
      if (rs.length) return { list: [{ id: 'help', label: 'Help' }], tg: { rules: rs } };
      return { list: nodeItems(S.at), tg: { node: S.at } };
    }
    function filterSubs(k) {
      const f = S.filt[k] || {};
      const groups = [...new Set(w().fw.rules.filter(r => r.dir === k && r.group).map(r => r.group))].sort(cmp);
      return {
        prof: PROFS.map(p => ({ id: 'fprof:' + p, label: `Filter by ${p} Profile`, check: f.profile === p })),
        state: [{ id: 'fstate:enabled', label: 'Filter by Enabled', check: f.state === 'enabled' }, { id: 'fstate:disabled', label: 'Filter by Disabled', check: f.state === 'disabled' }],
        group: groups.length ? groups.map(g => ({ id: 'fgroup:' + g, label: `Filter by ${g}`, check: f.group === g })) : [{ label: '(No groups)', dis: true }],
      };
    }
    function nodeItems(k) {
      const view = { label: 'View', sub: viewSub() };
      const refresh = { id: 'refresh', label: 'Refresh', icon: TI.refresh }, exp = { id: 'export', label: 'Export List...', icon: TI.export, dis: true }, hlp = { id: 'help', label: 'Help', icon: TI.help };
      if (k === 'root') return [{ label: 'Import Policy...', dis: true }, { label: 'Export Policy...', dis: true }, { label: 'Restore Default Policy', dis: true }, { label: 'Diagnose / Repair', dis: true }, SEP, view, SEP, refresh, SEP, { id: 'fwprops', label: 'Properties', icon: TI.props }, SEP, hlp];
      if (isRules(k)) {
        const fs = filterSubs(k), f = S.filt[k] || {};
        const it = [{ id: 'newrule', label: 'New Rule...', icon: IC.newrule }];
        if (S.clip && S.clip.dir === k) it.push({ id: 'paste', label: 'Paste', icon: IC.paste });
        it.push(SEP, { label: 'Filter by Profile', sub: fs.prof, icon: IC.filter }, { label: 'Filter by State', sub: fs.state, icon: IC.filter }, { label: 'Filter by Group', sub: fs.group, icon: IC.filter });
        if (f.profile || f.state || f.group != null) it.push({ id: 'fclear', label: 'Clear All Filters', icon: IC.unfilter });
        it.push(SEP, view, SEP, refresh, exp, SEP, hlp);
        return it;
      }
      if (k === 'csr') return [{ label: 'New Rule...', dis: true, icon: IC.newrule }, SEP, { label: 'Filter by Profile', icon: IC.filter, sub: PROFS.map(p => ({ label: `Filter by ${p} Profile`, dis: true })) },
        { label: 'Filter by State', icon: IC.filter, sub: [{ label: 'Filter by Enabled', dis: true }, { label: 'Filter by Disabled', dis: true }] }, SEP, view, SEP, refresh, exp, SEP, hlp];
      if (k === 'mon' || k === 'msa') return [view, SEP, refresh, SEP, hlp];
      return [view, SEP, refresh, exp, SEP, hlp];
    }
    function ruleItems(rs) {
      const it = [];
      if (rs.some(r => r.enabled)) it.push({ id: 'disable', label: 'Disable Rule', icon: IC.disable });
      if (rs.some(r => !r.enabled)) it.push({ id: 'enable', label: 'Enable Rule', icon: IC.enable });
      it.push(SEP, { id: 'cut', label: 'Cut', icon: IC.cut }, { id: 'copy', label: 'Copy', icon: IC.copy }, { id: 'delete', label: 'Delete', icon: TI.delete });
      if (rs.length === 1) it.push(SEP, { id: 'props', label: 'Properties', icon: TI.props });
      it.push(SEP, { id: 'help', label: 'Help', icon: TI.help });
      return it;
    }
    menus.addEventListener('mouseover', e => {
      const b = e.target.closest('.xmi'); if (!b || !MS) return;
      b.focus();
      const panel = b.closest('.xm'), it = panel._list[+b.dataset.i];
      if (it && it.sub && !b.disabled) { if (!MS.levels[panel._level + 1] || MS.levels[panel._level + 1]._from !== b) { const p = openSub(b); if (p) p._from = b; } }
      else closeLevels(panel._level + 1);
    });
    menus.addEventListener('click', e => { const b = e.target.closest('.xmi'); if (b) pickMenu(b); });
    menus.addEventListener('contextmenu', e => e.preventDefault());
    menus.addEventListener('keydown', e => {
      if (!MS) return;
      const panel = e.target.closest('.xm') || MS.levels[MS.levels.length - 1];
      const btns = [...panel.querySelectorAll('.xmi:not([disabled])')], i = btns.indexOf(document.activeElement);
      const k = e.key, keys = ['file', 'action', 'view', 'help'];
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); const n = btns[(i + (k === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length] || btns[0]; if (n) n.focus(); }
      else if (k === 'ArrowRight') { e.preventDefault(); const b = btns[i]; const it = b && panel._list[+b.dataset.i]; if (it && it.sub) pickMenu(b); else if (MS.bar) openBar(keys[(keys.indexOf(MS.bar) + 1) % 4]); }
      else if (k === 'ArrowLeft') { e.preventDefault(); if (panel._level > 0) { const from = panel._from; closeLevels(panel._level); if (from) from.focus(); } else if (MS.bar) openBar(keys[(keys.indexOf(MS.bar) + 3) % 4]); }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); if (panel._level > 0) { const from = panel._from; closeLevels(panel._level); if (from) from.focus(); } else { closeMenus(); (S.pane === 'list' && !lv.hidden ? lv : treeEl).focus(); } }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (btns[i]) pickMenu(btns[i]); }
      else if (k === 'Tab') e.preventDefault();
    });
    const outside = e => { if (MS && !menus.contains(e.target) && !(e.target.closest && e.target.closest('.mb')) && !(MS.from && MS.from.contains(e.target))) closeMenus(); };
    document.addEventListener('pointerdown', outside, true);

    // ---------- dialog boxes, drawn like real Win32 dialogs (same machinery as ADUC) ----------
    const DLGS = [];
    function dialog(o) {
      // o: { title, body, buttons: [[key, label, {def, dis, left}]], onButton(key, d) (false keeps it open, true closes), owner, modal, width, cls, onOpen, onClose }
      const el = document.createElement('div');
      el.className = 'xd' + (o.cls ? ' ' + o.cls : '');
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', o.title);
      const btns = o.buttons === undefined ? [['ok', 'OK', { def: true }], ['cancel', 'Cancel']] : o.buttons;
      el.innerHTML = `<div class="xd-t"><span class="xd-tt">${esc(o.title)}</span><button class="xd-tb xd-x" data-b="${btns && btns.some(b => b[0] === 'cancel') ? 'cancel' : '_x'}" aria-label="Close" title="Close">${XSVG}</button></div>
        <div class="xd-b">${o.body}</div>${btns && btns.length ? `<div class="xd-f">${btns.map(([k, l, f]) => `<button class="xb${f && f.def ? ' def' : ''}${f && f.left ? ' left' : ''}" data-b="${k}"${f && f.dis ? ' disabled' : ''}>${l}</button>`).join('')}</div>` : ''}`;
      if (o.width) el.style.width = typeof o.width === 'number' ? o.width + 'px' : o.width;
      const d = { el, o, owner: o.owner || null, ret: document.activeElement, close: () => closeDlg(d), q: s => el.querySelector(s), v: id => el.querySelector('#' + id) };
      if (ctx.popup) ctx.popup(el); else (ctx.layer || root).appendChild(el);
      position(d);
      if (o.modal !== false) block(d);
      DLGS.push(d);
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-b]'); if (!b || b.disabled) return;
        e.preventDefault();
        const k = b.dataset.b;
        if (k === '_x') { closeDlg(d); return; }
        const r = o.onButton ? o.onButton(k, d) : undefined;
        if (r === false) return;
        if (['ok', 'cancel', 'yes', 'no', 'close'].includes(k) || r === true) closeDlg(d);
      });
      el.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); const c = el.querySelector('.xd-f [data-b=cancel], .xd-f [data-b=close], .xd-f [data-b=no]'); if (c) c.click(); else closeDlg(d); return; }
        if (e.key === 'Enter') {
          const t = e.target;
          if (t.tagName === 'BUTTON' || t.tagName === 'A') { e.preventDefault(); if (!t.disabled) t.click(); return; }
          if (t.tagName === 'TEXTAREA' || t.closest('.xlist')) return;
          const def = el.querySelector('.xd-f .xb.def:not([disabled])');
          if (def) { e.preventDefault(); def.click(); }
        }
      });
      drag(d);
      if (o.onOpen) o.onOpen(d);
      // Focus at once so keys typed right after the dialog opens land in it; retry once the layout settles.
      const focus1 = () => { if (d.closed || el.contains(document.activeElement)) return; const f = el.querySelector('[autofocus]:not([disabled])') || el.querySelector('.xd-b input:not([disabled]):not([readonly]):not([type=radio]):not([type=checkbox]), .xd-f .xb.def'); if (f) f.focus({ preventScroll: true }); };
      focus1(); setTimeout(focus1, 20);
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
    function block(d) { // a modal box blocks its owner (the console, or the dialog that opened it) until it closes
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
    function flash(d) {
      d.el.classList.remove('flash'); void d.el.offsetWidth; d.el.classList.add('flash');
      const f = d.el.querySelector('.xd-f .xb.def') || d.el; if (f.focus) f.focus();
    }
    function raise(d) { d.el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); flash(d); }
    function closeDlg(d) {
      if (d.closed) return; d.closed = true;
      DLGS.filter(x => x.owner === d).forEach(closeDlg);
      if (d.shield) { d.shield._by = d.shield._by.filter(x => x !== d); if (!d.shield._by.length) d.shield.remove(); }
      d.el.remove(); DLGS.splice(DLGS.indexOf(d), 1);
      if (d.o.onClose) d.o.onClose(d);
      // Give focus back to what had it in the owner (e.g. the field an error box is about), else to its default button.
      const next = d.owner && !d.owner.closed ? (d.ret && d.ret.isConnected && !d.ret.disabled && d.owner.el.contains(d.ret) ? d.ret : d.owner.el.querySelector('.xd-f .xb.def')) : null;
      if (next) next.focus(); else if (!d.owner && !DLGS.some(x => x.o.modal !== false)) (S.pane === 'list' && !lv.hidden ? lv : treeEl).focus({ preventScroll: true });
    }
    function closeAll() { DLGS.slice().reverse().forEach(closeDlg); closeMenus(); }
    function msg(text, opt) {
      opt = opt || {};
      const paras = String(text).split('\n').map(p => p.trim() ? `<p>${esc(p)}</p>` : '').join('');
      return dialog({
        title: opt.title || TITLE, cls: 'xmsg', owner: opt.owner, width: 'auto',
        body: `<div class="xmsg-m"><i class="xmsg-i">${MBI[opt.icon || 'info']}</i><div class="xmsg-tx">${paras}</div></div>`,
        buttons: opt.buttons || [['ok', 'OK', { def: true }]], onButton: opt.onButton, onClose: opt.onClose,
      });
    }
    const errorBox = (text, owner) => msg(text, { icon: 'err', owner });
    const ask = (text, yes, opt) => msg(text, Object.assign({ icon: 'warn', buttons: [['yes', 'Yes', { def: true }], ['no', 'No']], onButton: k => { if (k === 'yes') yes(); } }, opt || {}));

    // ---------- form bits ----------
    const tb = (id, val, attrs) => `<input class="xt" id="${id}" value="${esc(val)}" ${attrs || ''} autocomplete="off" spellcheck="false">`;
    const ck = (id, label, on, attrs) => `<label class="xc"><input type="checkbox"${id ? ` id="${id}"` : ''}${on ? ' checked' : ''} ${attrs || ''}><span>${label}</span></label>`;
    const rb = (name, id, label, on, attrs) => `<label class="xc"><input type="radio" name="${name}"${id ? ` id="${id}"` : ''}${on ? ' checked' : ''} ${attrs || ''}><span>${label}</span></label>`;
    const bt = (label, attrs) => `<button class="xb" ${attrs || ''}>${label}</button>`;
    const lbl = t => `<span class="xl">${t}</span>`;
    function tabsHTML(rows) {
      return `<div class="xtabs" data-rows="${rows.length}">${rows.map((r, i) => `<div class="xtr" data-r="${i}">${r.map(t => `<button class="xtab" data-tab="${esc(t)}" role="tab">${esc(t)}</button>`).join('')}</div>`).join('')}</div>`;
    }
    function tabs(d, rows, first) { // Win32 tab control: the row you click moves next to the page, like real Windows
      const strip = d.q('.xtabs');
      const show = name => {
        const ri = rows.findIndex(r => r.includes(name));
        if (ri > -1 && ri !== rows.length - 1) { const r = rows.splice(ri, 1)[0]; rows.push(r); strip.innerHTML = tabsHTML(rows).replace(/^<div class="xtabs"[^>]*>|<\/div>$/g, ''); }
        strip.querySelectorAll('.xtab').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        d.el.querySelectorAll('.xpg').forEach(p => { p.hidden = p.dataset.pg !== name; });
        d.tab = name;
      };
      strip.addEventListener('click', e => { const b = e.target.closest('.xtab'); if (b) { show(b.dataset.tab); strip.querySelector(`.xtab[data-tab="${CSS.escape(b.dataset.tab)}"]`).focus(); } });
      strip.addEventListener('keydown', e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const all = rows.flat(), i = all.indexOf(d.tab), n = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
        show(n); strip.querySelector(`.xtab[data-tab="${CSS.escape(n)}"]`).focus(); e.preventDefault();
      });
      show(first || rows[rows.length - 1][0]);
      d.showTab = show;
    }
    const snap = dd => { const m = {}; dd.el.querySelectorAll('.xpanel [id]').forEach(i => { if (i.matches('input,select,textarea')) m[i.id] = (i.type === 'checkbox' || i.type === 'radio') ? i.checked : i.value; }); return m; };
    const diffs = dd => { const now = snap(dd), s = new Set(); for (const k in now) if (now[k] !== dd.init[k]) s.add(k); return s; };

    // ---------- protocol and ports (wizard Custom path + Protocols and Ports tab) ----------
    function protoHTML(pre, dir, r, lock) {
      const [pn, num] = protoUI(r.protocol);
      const lo = portOpts('local', dir, r.localPort), ro = portOpts('remote', dir, r.remotePort);
      const [ls, lt] = portUI(r.localPort, lo), [rs, rt] = portUI(r.remotePort, ro);
      const opts = (list, v) => list.map(x => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('');
      return `<div class="wf-pg">
        ${lbl('Protocol type:')}<select class="xs" id="${pre}_proto" ${lock}>${opts(PROTOS.map(p => p[0]), pn)}</select>
        ${lbl('Protocol number:')}<input class="xt wf-num" id="${pre}_pnum" value="${esc(num)}" maxlength="3" inputmode="numeric" autocomplete="off" ${lock}>
        ${lbl('Local port:')}<select class="xs" id="${pre}_lpt" ${lock}>${opts(lo, ls)}</select>
        <span></span>${tb(pre + '_lp', lt, lock)}
        <span></span><span class="wf-ex">Example: 80, 443, 5000-5010</span>
        ${lbl('Remote port:')}<select class="xs" id="${pre}_rpt" ${lock}>${opts(ro, rs)}</select>
        <span></span>${tb(pre + '_rp', rt, lock)}
        <span></span><span class="wf-ex">Example: 80, 443, 5000-5010</span></div>
        <div class="xrow sp wf-icmp"><span>Internet Control Message Protocol (ICMP) settings:</span>${bt('Customize...', 'disabled')}</div>`;
    }
    function wireProto(dd, pre, lock) {
      const P = id => dd.v(pre + '_' + id);
      const sync = () => {
        if (lock) return;
        const pn = P('proto').value, tu = pn === 'TCP' || pn === 'UDP';
        P('pnum').disabled = pn !== 'Custom';
        P('lpt').disabled = P('rpt').disabled = !tu;
        P('lp').disabled = !tu || P('lpt').value !== 'Specific Ports';
        P('rp').disabled = !tu || P('rpt').value !== 'Specific Ports';
      };
      P('proto').addEventListener('change', () => {
        const pn = P('proto').value, x = PROTOS.find(p => p[0] === pn);
        if (pn !== 'Custom') P('pnum').value = x ? x[1] : '';
        if (pn !== 'TCP' && pn !== 'UDP') { P('lpt').value = P('rpt').value = 'All Ports'; P('lp').value = P('rp').value = ''; }
        sync(); if (pn === 'Custom') P('pnum').focus();
      });
      for (const [s, t] of [['lpt', 'lp'], ['rpt', 'rp']]) P(s).addEventListener('change', () => { if (P(s).value !== 'Specific Ports') P(t).value = ''; sync(); if (!P(t).disabled) P(t).focus(); });
      sync();
    }
    function readProto(dd, pre, onErr) { // -> { protocol, localPort, remotePort } or null after an error box
      const P = id => dd.v(pre + '_' + id);
      let protocol = P('proto').value;
      if (protocol === 'Custom') {
        const n = P('pnum').value.trim();
        if (!/^\d{1,3}$/.test(n) || +n > 255) { if (onErr) onErr(); P('pnum').focus(); errorBox('The protocol number is not valid. Specify a number from 0 to 255.', dd); return null; }
        const known = PROTOS.find(p => p[1] === String(+n));
        protocol = known ? known[0] : String(+n);
      }
      const tu = protocol === 'TCP' || protocol === 'UDP';
      const port = (s, t) => {
        if (!tu || P(s).value === 'All Ports') return 'Any';
        if (P(s).value !== 'Specific Ports') return P(s).value;
        if (!validPorts(P(t).value)) { if (onErr) onErr(); P(t).focus(); errorBox(PORT_ERR, dd); return null; }
        return normPorts(P(t).value);
      };
      const localPort = port('lpt', 'lp'); if (localPort == null) return null;
      const remotePort = port('rpt', 'rp'); if (remotePort == null) return null;
      return { protocol, localPort, remotePort };
    }

    // ---------- IP address lists (wizard Scope step + Scope tab) and the real "IP Address" box ----------
    function addrHTML(pre, tokens, q, lock) {
      const any = !tokens.length, g = pre + '_g' + (++uid);
      return `${q ? `<p class="wf-q">${q}</p>` : ''}<div class="wf-fg"><i class="ic big">${BIG.net}</i><div class="wf-fgc">
        ${rb(g, pre + '_any', 'Any IP address', any, lock)}${rb(g, pre + '_these', 'These IP addresses:', !any, lock)}
        <div class="wf-al"><div class="wf-alist" id="${pre}_list" tabindex="0" role="listbox" aria-label="IP addresses"></div>
        <div class="wf-alb"><button class="xb" data-ab="add">Add...</button><button class="xb" data-ab="edit">Edit...</button><button class="xb" data-ab="rem">Remove</button></div></div></div></div>`;
    }
    function wireAddr(dd, pre, st, onChange) {
      const box = dd.v(pre + '_list'), wrap = box.closest('.wf-al'), these = dd.v(pre + '_these');
      const btn = k => wrap.querySelector(`[data-ab="${k}"]`);
      st.sel = -1;
      const on = () => these.checked && !these.disabled;
      const paint = () => {
        box.innerHTML = st.tokens.map((t, i) => `<div class="wf-ali${i === st.sel ? ' sel' : ''}" data-i="${i}" role="option" aria-selected="${i === st.sel}">${esc((preset(t) || [t])[0])}</div>`).join('');
        box.classList.toggle('dis', !on());
        btn('add').disabled = !on(); btn('edit').disabled = btn('rem').disabled = !on() || st.sel < 0;
      };
      const change = () => { st.dirty = true; paint(); if (onChange) onChange(); };
      dd.v(pre + '_any').addEventListener('change', change); these.addEventListener('change', change);
      const add = () => ipDialog(dd, null).then(t => { if (t == null) return; let i = st.tokens.findIndex(x => x.toLowerCase() === t.toLowerCase()); if (i < 0) { st.tokens.push(t); i = st.tokens.length - 1; } st.sel = i; change(); box.focus(); });
      const edit = () => { if (st.sel < 0) return; ipDialog(dd, st.tokens[st.sel]).then(t => { if (t == null) return; st.tokens[st.sel] = t; change(); box.focus(); }); };
      const rem = () => { if (st.sel < 0) return; st.tokens.splice(st.sel, 1); st.sel = Math.min(st.sel, st.tokens.length - 1); change(); box.focus(); };
      box.addEventListener('click', e => { if (!on()) return; const it = e.target.closest('.wf-ali'); st.sel = it ? +it.dataset.i : -1; paint(); });
      box.addEventListener('dblclick', e => { if (on() && e.target.closest('.wf-ali')) edit(); });
      box.addEventListener('keydown', e => {
        if (!on()) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (st.tokens.length) { st.sel = clamp(st.sel + (e.key === 'ArrowDown' ? 1 : -1), 0, st.tokens.length - 1); paint(); } }
        else if (e.key === 'Delete') { e.preventDefault(); rem(); }
        else if (e.key === 'Enter' && st.sel > -1) { e.preventDefault(); e.stopPropagation(); edit(); }
      });
      wrap.addEventListener('click', e => { const b = e.target.closest('[data-ab]'); if (!b || b.disabled) return; ({ add, edit, rem })[b.dataset.ab](); });
      st.these = () => these.checked;
      st.value = () => these.checked && st.tokens.length ? st.tokens.join(', ') : 'Any';
      paint();
    }
    function ipDialog(owner, cur) { // -> Promise<token | null>
      return new Promise(res => {
        let out = null;
        const ps = cur != null && preset(cur), rng = cur != null && !ps && /^[\d.]+\s*-\s*[\d.]+$/.test(cur);
        const kind = ps ? 'set' : rng ? 'range' : 'one';
        const [from, to] = rng ? cur.split('-').map(s => s.trim()) : ['', ''];
        const g = 'ip' + (++uid);
        dialog({
          title: 'IP Address', owner, width: 420, cls: 'wf-dlg wf-ip',
          body: `<p>Specify the IP addresses to match:</p>
            ${rb(g, 'ip_one', 'This IP address or subnet:', kind === 'one')}
            <div class="ind">${tb('ip_v', kind === 'one' ? cur || '' : '')}
              <div class="wf-exg"><span>Examples:</span><span>192.168.0.12<br>192.168.1.0/24<br>2002:9d3b:1a31:4:208:74ff:fe39:6c43<br>2002:9d3b:1a31:4:208:74ff:fe39:0/112</span></div></div>
            ${rb(g, 'ip_rng', 'This IP address range:', kind === 'range')}
            <div class="ind wf-rng">${lbl('From:')}${tb('ip_from', from)}${lbl('To:')}${tb('ip_to', to)}</div>
            ${rb(g, 'ip_set', 'Predefined set of computers:', kind === 'set')}
            <div class="ind"><select class="xs" id="ip_pre">${PRESETS.map(([l, v]) => `<option value="${v}"${(ps ? ps[1] : 'LocalSubnet') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
            <p class="wf-lm"><a class="xa" data-b="_learn" href="#">Learn more about specifying IP addresses</a></p>`,
          onOpen: dd => {
            const sync = () => {
              dd.v('ip_v').disabled = !dd.v('ip_one').checked;
              dd.v('ip_from').disabled = dd.v('ip_to').disabled = !dd.v('ip_rng').checked;
              dd.v('ip_pre').disabled = !dd.v('ip_set').checked;
            };
            ['ip_one', 'ip_rng', 'ip_set'].forEach(id => dd.v(id).addEventListener('change', () => { sync(); const f = dd.v(id === 'ip_one' ? 'ip_v' : id === 'ip_rng' ? 'ip_from' : 'ip_pre'); f.focus(); }));
            sync();
            const f = dd.v(kind === 'one' ? 'ip_v' : kind === 'range' ? 'ip_from' : 'ip_pre'); f.setAttribute('autofocus', '');
          },
          onButton: (k, dd) => {
            if (k === '_learn') { help(); return false; }
            if (k !== 'ok') return;
            const V = id => dd.v(id).value.trim();
            if (dd.v('ip_set').checked) { out = V('ip_pre'); return; }
            if (dd.v('ip_rng').checked) {
              const a = V('ip_from'), b = V('ip_to');
              if (!SEC.validAddrList(a) || ip4(a) == null || !SEC.validAddrList(b) || ip4(b) == null) { dd.v(ip4(a) == null ? 'ip_from' : 'ip_to').focus(); errorBox('The IP address range is not valid. Type a valid IPv4 address in both From and To.', dd); return false; }
              if (ip4(a) > ip4(b)) { dd.v('ip_from').focus(); errorBox('The IP address range is not valid. The From address must be lower than or equal to the To address.', dd); return false; }
              out = ip4(a) === ip4(b) ? a : `${a}-${b}`; return;
            }
            const v = V('ip_v');
            const ok = /^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(v) && SEC.validAddrList(v);
            if (!ok) { dd.v('ip_v').focus(); dd.v('ip_v').select(); errorBox('The IP address or subnet is not valid.\nType an address such as 192.168.0.12, or a subnet such as 192.168.1.0/24.', dd); return false; }
            if (v.includes('/')) { // like Windows, show the subnet by its network address
              const [base, bits] = v.split('/'), k2 = +bits, mask = k2 === 0 ? 0 : (~0 << (32 - k2)) >>> 0;
              out = k2 === 32 ? base : `${ipStr((ip4(base) & mask) >>> 0)}/${k2}`;
            } else out = v;
          },
          onClose: () => res(out),
        });
      });
    }

    // ---------- New Inbound/Outbound Rule Wizard ----------
    const STEPS = { program: ['type', 'program', 'action', 'profile', 'name'], port: ['type', 'ports', 'action', 'profile', 'name'], predef: ['type', 'predef', 'action'], custom: ['type', 'program', 'proto', 'scope', 'action', 'profile', 'name'] };
    const PAGE = {
      type: ['Rule Type', 'Select the type of firewall rule to create.'],
      program: ['Program', 'Specify the full program path and executable name of the program that this rule matches.'],
      ports: ['Protocol and Ports', 'Specify the protocols and ports to which this rule applies.'],
      proto: ['Protocol and Ports', 'Specify the protocols and ports to which this rule applies.'],
      scope: ['Scope', 'Specify the local and remote IP addresses to which this rule applies.'],
      predef: ['Predefined Rules', 'Select the rules to be created for this experience.'],
      action: ['Action', 'Specify the action to be taken when a connection matches the conditions specified in the rule.'],
      profile: ['Profile', 'Specify the profiles for which this rule applies.'],
      name: ['Name', 'Specify the name and description of this rule.'],
    };
    const ACTION_HTML = g => `<p class="wf-q">What action should be taken when a connection matches the specified conditions?</p>
      <div class="wf-o">${rb(g, 'wz_allow', 'Allow the connection', true)}<p class="wf-ox">This includes connections that are protected with IPsec as well as those are not.</p></div>
      <div class="wf-o">${rb(g, 'wz_secure', 'Allow the connection if it is secure')}<p class="wf-ox">This includes only connections that have been authenticated by using IPsec. Connections will be secured using the settings in IPsec properties and rules in the Connection Security Rule node.</p><div class="wf-ox">${bt('Customize...', 'disabled')}</div></div>
      <div class="wf-o">${rb(g, 'wz_block', 'Block the connection')}</div>`;
    function wizard(dir) {
      const W = w();
      const D = dir === 'in' ? 'Inbound' : 'Outbound', L = dir === 'in' ? 'local' : 'remote';
      const groups = [...new Set(W.fw.rules.filter(r => r.dir === dir && r.group).map(r => r.group))].sort(cmp);
      const la = { tokens: [] }, ra = { tokens: [] };
      let type = 'program', idx = 0, pdGroup = null;
      const g = 'wz' + (++uid);
      const pages = {
        type: `<p class="wf-q">What type of rule would you like to create?</p>
          <div class="wf-o">${rb(g + 't', 'wz_tprog', 'Program', true, 'autofocus')}<p class="wf-ox">Rule that controls connections for a program.</p></div>
          <div class="wf-o">${rb(g + 't', 'wz_tport', 'Port')}<p class="wf-ox">Rule that controls connections for a TCP or UDP port.</p></div>
          <div class="wf-o">${rb(g + 't', 'wz_tpre', 'Predefined:', false, groups.length ? '' : 'disabled')}<div class="wf-ox"><select class="xs wf-grp" id="wz_grp"${groups.length ? '' : ' disabled'}>${groups.map(x => `<option>${esc(x)}</option>`).join('')}</select></div><p class="wf-ox">Rule that controls connections for a Windows experience.</p></div>
          <div class="wf-o">${rb(g + 't', 'wz_tcus', 'Custom')}<p class="wf-ox">Custom rule.</p></div>
          <p class="wf-lm"><a class="xa" data-b="_learn" href="#">Learn more about rule types</a></p>`,
        program: `<p class="wf-q">Does this rule apply to all programs or a specific program?</p>
          <div class="wf-o">${rb(g + 'p', 'wz_pall', 'All programs')}<p class="wf-ox">Rule applies to all connections on the computer that match other rule properties.</p></div>
          <div class="wf-o">${rb(g + 'p', 'wz_pthis', 'This program path:', true)}<div class="wf-ox xrow">${tb('wz_path', '')}${bt('Browse...', 'disabled')}</div>
            <div class="wf-ox wf-exg"><span>Example:</span><span>c:\\path\\program.exe<br>%ProgramFiles%\\browser\\browser.exe</span></div></div>
          <div class="wf-svc"><p class="wf-q">Services</p><div class="xrow sp"><span>Specify which services this rule applies to.</span>${bt('Customize...', 'disabled')}</div></div>`,
        ports: `<p class="wf-q">Does this rule apply to TCP or UDP?</p>
          <div class="wf-o">${rb(g + 'u', 'wz_tcp', 'TCP', true)}${rb(g + 'u', 'wz_udp', 'UDP')}</div>
          <p class="wf-q">Does this rule apply to all ${L} ports or specific ${L} ports?</p>
          <div class="wf-o">${rb(g + 's', 'wz_pa', `All ${L} ports`)}<div class="wf-prow">${rb(g + 's', 'wz_ps', `Specific ${L} ports:`, true)}${tb('wz_ports', '')}</div><p class="wf-ex wf-prx">Example: 80, 443, 5000-5010</p></div>`,
        proto: `<p class="wf-q">To which ports and protocols does this rule apply?</p>${protoHTML('wz', dir, { protocol: 'Any', localPort: 'Any', remotePort: 'Any' }, '')}`,
        scope: addrHTML('wz_la', [], 'Which local IP addresses does this rule apply to?') + `<div class="xrow sp wf-ift"><span>Customize the interface types to which this rule applies:</span>${bt('Customize...', 'disabled')}</div>`
          + addrHTML('wz_ra', [], 'Which remote IP addresses does this rule apply to?'),
        predef: `<p class="wf-q">Which rules would you like to create?</p><p>The following rules define network connectivity requirements for the selected feature group. Checked rules will be created. If a rule already exists and is checked, the contents of the existing rule will be overwritten.</p><div class="wf-pdbox"></div>`,
        action: ACTION_HTML(g + 'a'),
        profile: `<p class="wf-q">When does this rule apply?</p>
          <div class="wf-o">${ck('wz_dom', 'Domain', true)}<p class="wf-ox">Applies when a computer is connected to its corporate domain.</p></div>
          <div class="wf-o">${ck('wz_priv', 'Private', true)}<p class="wf-ox">Applies when a computer is connected to a private network location, such as a home or work place.</p></div>
          <div class="wf-o">${ck('wz_pub', 'Public', true)}<p class="wf-ox">Applies when a computer is connected to a public network location.</p></div>`,
        name: `<div class="wf-nm">${lbl('Name:')}${tb('wz_name', '', 'maxlength="200"')}${lbl('Description (optional):')}<textarea class="xt" id="wz_desc" rows="4" spellcheck="false"></textarea></div>`,
      };
      dialog({
        title: `New ${D} Rule Wizard`, width: 700, cls: 'wf-dlg wf-wiz',
        body: `<div class="wf-wh"><div class="wf-wht"><b class="wf-wtt"></b><span class="wf-wtd"></span></div><i class="ic big">${BIG.rule}</i></div>
          <div class="wf-wm"><div class="wf-steps"><b>Steps:</b><ul class="wf-stl"></ul></div>
          <div class="wf-wc">${Object.keys(pages).map(p => `<div class="wf-wp" data-p="${p}" hidden>${pages[p]}</div>`).join('')}</div></div>`,
        buttons: [['_back', '&lt; Back', { dis: true }], ['_next', 'Next &gt;', { def: true }], ['cancel', 'Cancel']],
        onOpen: dd => {
          const C = id => dd.v(id).checked;
          const sync = () => {
            dd.v('wz_path').disabled = !C('wz_pthis');
            dd.v('wz_ports').disabled = !C('wz_ps');
          };
          [['wz_pall', null], ['wz_pthis', 'wz_path'], ['wz_pa', null], ['wz_ps', 'wz_ports']].forEach(([id, f]) => dd.v(id).addEventListener('change', () => { sync(); if (f) dd.v(f).focus(); }));
          dd.v('wz_grp').addEventListener('change', () => { dd.v('wz_tpre').checked = true; });
          dd.v('wz_grp').addEventListener('pointerdown', () => { if (!dd.v('wz_tpre').disabled) dd.v('wz_tpre').checked = true; });
          wireProto(dd, 'wz', '');
          wireAddr(dd, 'wz_la', la); wireAddr(dd, 'wz_ra', ra);
          dd.sync = sync;
          dd.show = () => {
            const st = STEPS[type], p = st[idx];
            dd.el.querySelectorAll('.wf-wp').forEach(x => { x.hidden = x.dataset.p !== p; });
            dd.q('.wf-wtt').textContent = PAGE[p][0]; dd.q('.wf-wtd').textContent = PAGE[p][1];
            dd.q('.wf-stl').innerHTML = st.map((s, i) => `<li class="${i === idx ? 'on' : ''}"${i === idx ? ' aria-current="step"' : ''}>${PAGE[s][0]}</li>`).join('');
            dd.q('[data-b=_back]').disabled = idx === 0;
            dd.q('[data-b=_next]').innerHTML = idx === st.length - 1 ? 'Finish' : 'Next &gt;';
            dd.q('.wf-svc').hidden = type !== 'custom';
            dd.q('.wf-wc').scrollTop = 0;
            const pg = dd.q(`.wf-wp[data-p="${p}"]`);
            const f = p === 'name' ? dd.v('wz_name') : pg.querySelector('input[type=radio]:checked:not(:disabled), input:not([type=radio]):not(:disabled), select:not(:disabled)');
            if (f) f.focus(); else dd.q('[data-b=_next]').focus();
          };
          sync(); dd.show();
        },
        onButton: (k, dd) => {
          const V = id => dd.v(id).value, C = id => dd.v(id).checked;
          if (k === '_learn') { help(); return false; }
          if (k === '_back') { idx = Math.max(0, idx - 1); dd.show(); return false; }
          if (k !== '_next') return;
          const st = STEPS[type], p = st[idx];
          const fail = (text, focusId) => { const f = focusId && dd.v(focusId); if (f && !f.disabled) { f.focus(); if (f.select) f.select(); } errorBox(text, dd); return false; };
          if (p === 'type') {
            const nt = C('wz_tport') ? 'port' : C('wz_tpre') ? 'predef' : C('wz_tcus') ? 'custom' : 'program';
            if (nt !== type) { type = nt; if (type === 'program') dd.v('wz_pthis').checked = true; if (type === 'custom') dd.v('wz_pall').checked = true; dd.sync(); }
            if (type === 'predef' && V('wz_grp') !== pdGroup) { pdGroup = V('wz_grp'); fillPredef(dd); }
          } else if (p === 'program') {
            if (C('wz_pthis') && !V('wz_path').trim()) return fail('You must specify the program path, or select All programs.', 'wz_path');
          } else if (p === 'ports') {
            if (C('wz_ps') && !validPorts(V('wz_ports'))) return fail(PORT_ERR, 'wz_ports');
          } else if (p === 'proto') {
            if (!readProto(dd, 'wz')) return false;
          } else if (p === 'scope') {
            if ((C('wz_la_these') && !la.tokens.length) || (C('wz_ra_these') && !ra.tokens.length)) return fail(ADDR_EMPTY);
          } else if (p === 'predef') {
            if (!dd.el.querySelector('.wf-pdl input[data-pd]:checked')) return fail('You must select at least one rule.');
          } else if (p === 'profile') {
            if (!['wz_dom', 'wz_priv', 'wz_pub'].some(id => C(id))) return fail('You must select at least one profile.');
          } else if (p === 'name') {
            if (!V('wz_name').trim()) return fail('You must specify a name for this rule.', 'wz_name');
          }
          if (idx === STEPS[type].length - 1) return finish(dd);
          idx++; dd.show(); return false;
        },
      });
      function fillPredef(dd) {
        const rs = w().fw.rules.filter(r => r.dir === dir && r.group === pdGroup).sort((a, b) => cmp(a.name, b.name));
        dd.q('.wf-pdbox').innerHTML = `<div class="xlist wf-pdl" tabindex="0"><table><thead><tr><th style="width:86px">Rule Exists</th><th style="width:260px">Name</th><th style="width:64px">Profile</th><th style="width:210px">Description</th><th class="fill"></th></tr></thead>
          <tbody>${rs.map(r => `<tr><td><label class="xc"><input type="checkbox" checked data-pd="${esc(r.id)}"><span>Yes</span></label></td><td><span class="nm"><i class="ic">${ruleIcon(r)}</i><span>${esc(r.name)}</span></span></td><td>${esc(r.profile || 'All')}</td><td>${esc(r.desc)}</td><td class="fill"></td></tr>`).join('')}</tbody></table></div>`;
      }
      function finish(dd) {
        const V = id => dd.v(id).value, C = id => dd.v(id).checked;
        const W2 = w(), action = C('wz_block') ? 'Block' : 'Allow', secure = C('wz_secure');
        if (type === 'predef') { // enable/update the group's existing rules; never duplicate them
          const ids = [...dd.el.querySelectorAll('.wf-pdl input[data-pd]:checked')].map(i => i.dataset.pd);
          for (const id of ids) { const r = SEC.fwRule(W2, id); if (!r) continue; const at = { enabled: true, action }; if (!!r.secure !== secure) at.secure = secure; SEC.fwSet(W2, r, at, 'gui'); }
          changed(); showRules(dir, ids); return true;
        }
        const profs = [['wz_dom', 'Domain'], ['wz_priv', 'Private'], ['wz_pub', 'Public']].filter(([id]) => C(id)).map(x => x[1]);
        const spec = { name: V('wz_name').trim(), desc: V('wz_desc').trim(), dir, action, protocol: 'Any', localPort: 'Any', remotePort: 'Any', localAddr: 'Any', remoteAddr: 'Any', program: 'Any', profile: profStr(profs), enabled: true };
        if (type === 'program' || type === 'custom') spec.program = C('wz_pthis') ? V('wz_path').trim() : 'Any';
        if (type === 'port') { spec.protocol = C('wz_udp') ? 'UDP' : 'TCP'; spec[dir === 'in' ? 'localPort' : 'remotePort'] = C('wz_ps') ? normPorts(V('wz_ports')) : 'Any'; }
        if (type === 'custom') { const pp = readProto(dd, 'wz'); if (!pp) return false; Object.assign(spec, pp); spec.localAddr = la.value(); spec.remoteAddr = ra.value(); }
        if (secure) spec.secure = true;
        const r = SEC.fwAdd(W2, spec, 'gui');
        changed(); showRules(dir, [r.id]);
        return true;
      }
    }
    function showRules(dir, ids) { // select rules in their list (after the wizard or a paste)
      if (S.at !== dir) go(dir, { quiet: true });
      S.sel = new Set(ids.filter(id => S.items.some(i => i.key === id))); S.anchor = S.focusKey = [...S.sel][0] || null; S.pane = 'list';
      render();
      const tr = S.focusKey && lv.querySelector(`tbody tr[data-k="${enc(S.focusKey)}"]`); if (tr) tr.scrollIntoView({ block: 'nearest' });
    }

    // ---------- rule property sheet ----------
    function ruleProps(id) {
      const W = w(), r = SEC.fwRule(W, id); if (!r) return null;
      SEC.read(W, 'fw:' + r.id, 'gui');
      const ex = DLGS.find(x => x.sheetKey === id && !x.closed);
      if (ex) { raise(ex); return ex; }
      const sys = !!r.sys, lock = sys ? 'disabled' : '', g = 'pa' + (++uid);
      const prog = r.program && !/^any$/i.test(r.program) ? r.program : '';
      const profs = profsOf(r.profile);
      const la = { tokens: toks(r.localAddr) }, ra = { tokens: toks(r.remoteAddr) };
      const box = (title, body) => `<fieldset class="xfs"><legend>${title}</legend>${body}</fieldset>`;
      const userBox = (only, skip, what) => box(`Authorized ${what}`, `${ck('', `Only allow connections from these ${what}:`, false, 'disabled')}<div class="wf-al"><div class="wf-alist dis"></div><div class="wf-alb">${bt('Add...', 'disabled')}${bt('Remove', 'disabled')}</div></div>`)
        + box('Exceptions', `${ck('', `Skip this rule for connections from these ${what}:`, false, 'disabled')}<div class="wf-al"><div class="wf-alist dis"></div><div class="wf-alb">${bt('Add...', 'disabled')}${bt('Remove', 'disabled')}</div></div>`);
      const pages = `
        <div class="xpg" data-pg="General">${sys ? `<div class="wf-pre"><i class="ic">${IC.info}</i><span>This is a predefined rule and some of its properties cannot be modified.</span></div>` : ''}
          ${box('General', `<div class="wf-fg"><i class="ic big">${BIG.rule}</i><div class="wf-fgc">${lbl('Name:')}${tb('p_name', r.name, lock)}${lbl('Description:')}<textarea class="xt" id="p_desc" rows="3" spellcheck="false" ${lock}>${esc(r.desc)}</textarea>${ck('p_en', 'Enabled', r.enabled)}</div></div>`)}
          ${box('Action', `<div class="wf-fg"><i class="ic big">${BIG.act}</i><div class="wf-fgc">${rb(g, 'p_allow', 'Allow the connection', r.action !== 'Block' && !r.secure)}${rb(g, 'p_sec', 'Allow the connection if it is secure', r.action !== 'Block' && !!r.secure)}<div class="ind">${bt('Customize...', 'disabled')}</div>${rb(g, 'p_block', 'Block the connection', r.action === 'Block')}</div></div>`)}</div>
        <div class="xpg" data-pg="Programs and Services">
          ${box('Programs', `<div class="wf-fg"><i class="ic big">${BIG.prog}</i><div class="wf-fgc">${rb(g + 'p', 'p_pall', 'All programs that meet the specified conditions', !prog, lock)}${rb(g + 'p', 'p_pthis', 'This program:', !!prog, lock)}<div class="xrow ind">${tb('p_prog', prog, lock)}${bt('Browse...', 'disabled')}</div></div></div>`)}
          ${box('Application Packages', `<div class="xrow sp top"><span>Specify the application packages to which this rule applies.</span>${bt('Settings...', 'disabled')}</div>`)}
          ${box('Services', `<div class="xrow sp top"><span>Specify the services to which this rule applies.</span>${bt('Settings...', 'disabled')}</div>`)}</div>
        <div class="xpg" data-pg="Remote Computers">${userBox('', '', 'computers')}</div>
        <div class="xpg" data-pg="Protocols and Ports">${box('Protocols and ports', protoHTML('p', r.dir, r, lock))}</div>
        <div class="xpg" data-pg="Scope">${box('Local IP address', addrHTML('p_la', la.tokens, ''))}${box('Remote IP address', addrHTML('p_ra', ra.tokens, ''))}</div>
        <div class="xpg" data-pg="Advanced">
          ${box('Profiles', `<div class="wf-fg"><i class="ic big">${BIG.globe}</i><div class="wf-fgc">${ck('p_dom', 'Domain', profs.includes('Domain'))}${ck('p_priv', 'Private', profs.includes('Private'))}${ck('p_pub', 'Public', profs.includes('Public'))}</div></div>`)}
          ${box('Interface types', `<div class="xrow sp top"><span>Specify the interface types to which this rule applies.</span>${bt('Customize...', 'disabled')}</div>`)}
          ${r.dir === 'in' ? box('Edge traversal', `<p>Edge traversal allows the computer to accept unsolicited inbound packets that have passed through an edge device such as a Network Address Translation (NAT) router or firewall.</p><select class="xs" disabled><option>Block edge traversal</option></select>`) : ''}</div>
        <div class="xpg" data-pg="Local Principals">${userBox('', '', 'users')}</div>
        <div class="xpg" data-pg="Remote Users">${userBox('', '', 'users')}</div>`;
      const rows = () => [['Protocols and Ports', 'Scope', 'Advanced', 'Local Principals', 'Remote Users'], ['General', 'Programs and Services', 'Remote Computers']];
      return dialog({
        title: `${r.name} Properties`, width: 440, modal: false, cls: 'xsheet wf-dlg wf-props',
        body: tabsHTML(rows()) + `<div class="xpanel">${pages}</div>`,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }]],
        onOpen: dd => {
          dd.sheetKey = id;
          tabs(dd, rows(), 'General');
          dd.mark = () => { dd.q('[data-b=apply]').disabled = false; };
          dd.q('.xpanel').addEventListener('input', dd.mark); dd.q('.xpanel').addEventListener('change', dd.mark);
          wireProto(dd, 'p', lock);
          const syncProg = () => { if (!sys) dd.v('p_prog').disabled = !dd.v('p_pthis').checked; };
          dd.v('p_pall').addEventListener('change', syncProg); dd.v('p_pthis').addEventListener('change', () => { syncProg(); dd.v('p_prog').focus(); });
          syncProg();
          wireAddr(dd, 'p_la', la, dd.mark); wireAddr(dd, 'p_ra', ra, dd.mark);
          dd.init = snap(dd);
        },
        onButton: (k, dd) => {
          if (k !== 'ok' && k !== 'apply') return;
          if (dd.q('[data-b=apply]').disabled) return k === 'ok' ? undefined : false;
          if (!saveRule(dd, id, la, ra)) return false;
          dd.init = snap(dd); la.dirty = ra.dirty = false; dd.q('[data-b=apply]').disabled = true;
          return k === 'ok' ? undefined : false;
        },
      });
    }
    function saveRule(dd, id, la, ra) {
      const W = w(), r = SEC.fwRule(W, id);
      if (!r) { errorBox('The rule could not be found. It may have been deleted.', dd); return false; }
      const V = x => dd.v(x).value, C = x => dd.v(x).checked, ch = diffs(dd), has = (...ids) => ids.some(x => ch.has(x));
      const bad = (tab, text, focusId) => { dd.showTab(tab); if (focusId) dd.v(focusId).focus(); errorBox(text, dd); return false; };
      const at = {};
      if (!r.sys) {
        if (has('p_name')) { const n = V('p_name').trim(); if (!n) return bad('General', 'You must specify a name for this rule.', 'p_name'); at.name = n; }
        if (has('p_desc')) at.desc = V('p_desc');
        if (has('p_pall', 'p_pthis', 'p_prog')) {
          if (C('p_pthis')) { const p = V('p_prog').trim(); if (!p) return bad('Programs and Services', 'You must specify the program path, or select All programs that meet the specified conditions.', 'p_prog'); at.program = p; }
          else at.program = 'Any';
        }
        if (has('p_proto', 'p_pnum', 'p_lpt', 'p_lp', 'p_rpt', 'p_rp')) { const pp = readProto(dd, 'p', () => dd.showTab('Protocols and Ports')); if (!pp) return false; Object.assign(at, pp); }
      }
      if (has('p_en')) at.enabled = C('p_en');
      if (has('p_allow', 'p_sec', 'p_block')) { at.action = C('p_block') ? 'Block' : 'Allow'; const sec = C('p_sec'); if (sec !== !!r.secure) at.secure = sec; }
      if (has('p_dom', 'p_priv', 'p_pub')) {
        const ps = [['p_dom', 'Domain'], ['p_priv', 'Private'], ['p_pub', 'Public']].filter(([x]) => C(x)).map(x => x[1]);
        if (!ps.length) return bad('Advanced', 'You must select at least one profile.');
        at.profile = profStr(ps);
      }
      for (const [st, pre, key] of [[la, 'p_la', 'localAddr'], [ra, 'p_ra', 'remoteAddr']]) {
        if (!st.dirty) continue;
        if (st.these() && !st.tokens.length) return bad('Scope', ADDR_EMPTY);
        at[key] = st.value();
      }
      if (Object.keys(at).length) SEC.fwSet(W, r, at, 'gui');
      changed();
      dd.el.querySelector('.xd-tt').textContent = `${r.name} Properties`; dd.el.setAttribute('aria-label', `${r.name} Properties`);
      return true;
    }

    // ---------- Windows Defender Firewall Properties (the profiles; shown, not changeable here) ----------
    function fwProps() {
      const ex = DLGS.find(x => x.sheetKey === '#fw' && !x.closed); if (ex) { raise(ex); return; }
      const P = w().fw.profiles || {};
      const DESC = { Domain: 'Specify behavior for when a computer is connected to its corporate domain.', Private: 'Specify behavior for when a computer is connected to a private network location.', Public: 'Specify behavior for when a computer is connected to a public network location.' };
      const sel = (opts, v) => `<select class="xs" disabled>${opts.map(([val, l]) => `<option${val === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
      const g = 'fp' + (++uid);
      const page = n => {
        const p = P[n] || {};
        return `<div class="xpg" data-pg="${n} Profile"><p>${DESC[n]}</p>
          <fieldset class="xfs"><legend>State</legend><div class="wf-fg"><i class="ic big">${p.on === false ? BIG.shieldBad : BIG.shield}</i><div class="wf-fgc"><div class="wf-pg wide">
            ${lbl('Firewall state:')}${sel([[true, 'On (recommended)'], [false, 'Off']], p.on !== false)}
            ${lbl('Inbound connections:')}${sel([['Block', 'Block (default)'], ['BlockAll', 'Block all connections'], ['Allow', 'Allow']], p.inbound || 'Block')}
            ${lbl('Outbound connections:')}${sel([['Allow', 'Allow (default)'], ['Block', 'Block']], p.outbound || 'Allow')}</div>
            <div class="xrow sp wf-mt"><span>Protected network connections:</span>${bt('Customize...', 'disabled')}</div></div></div></fieldset>
          <fieldset class="xfs"><legend>Settings</legend><div class="wf-fg"><i class="ic big">${BIG.gear}</i><div class="wf-fgc xrow sp top"><span>Specify settings that control Windows Defender Firewall behavior.</span>${bt('Customize...', 'disabled')}</div></div></fieldset>
          <fieldset class="xfs"><legend>Logging</legend><div class="wf-fg"><i class="ic big">${BIG.doc}</i><div class="wf-fgc xrow sp top"><span>Specify logging settings for troubleshooting.</span>${bt('Customize...', 'disabled')}</div></div></fieldset></div>`;
      };
      const ipsec = `<div class="xpg" data-pg="IPsec Settings">
        <fieldset class="xfs"><legend>IPsec defaults</legend><div class="xrow sp top"><span>Specify settings used by IPsec to establish secured connections.</span>${bt('Customize...', 'disabled')}</div></fieldset>
        <fieldset class="xfs"><legend>IPsec exemptions</legend><p>Exempting ICMP from all IPsec requirements can simplify troubleshooting of network connectivity issues.</p><div class="wf-pg wide">${lbl('Exempt ICMP from IPsec:')}<select class="xs" disabled><option>No (default)</option><option>Yes</option></select></div></fieldset>
        <fieldset class="xfs"><legend>IPsec tunnel authorization</legend><p>Specify the users and computers that are authorized to establish IPsec tunnel connections to this computer.</p>${rb(g, '', 'None', true, 'disabled')}<div class="xrow sp">${rb(g, '', 'Advanced', false, 'disabled')}${bt('Customize...', 'disabled')}</div></fieldset></div>`;
      const rows = () => [['Domain Profile', 'Private Profile', 'Public Profile', 'IPsec Settings']];
      dialog({
        title: 'Windows Defender Firewall with Advanced Security on Local Computer Properties', width: 440, modal: false, cls: 'xsheet wf-dlg wf-fwp',
        body: tabsHTML(rows()) + `<div class="xpanel">${PROFS.map(page).join('')}${ipsec}</div>`,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }]],
        onOpen: dd => { dd.sheetKey = '#fw'; tabs(dd, rows(), 'Domain Profile'); },
      });
    }
    function about() {
      dialog({
        title: `About ${TITLE}`, width: 420, cls: 'xabout',
        body: `<div class="xmsg-m"><i class="xmsg-i">${BIG.root}</i><div class="xmsg-tx"><p><b>${TITLE}</b></p><p>A practice copy of the Windows Defender Firewall with Advanced Security console (wf.msc) for Mochi Help Desk. It looks and works like the console on Windows Server 2025, but the firewall on DC01 only exists in your browser.</p></div></div>`,
        buttons: [['ok', 'OK', { def: true }]],
      });
    }

    // ---------- the actions themselves ----------
    function setFilter(k, key, val) {
      if (!isRules(k)) return;
      if (S.at !== k) go(k);
      const f = S.filt[k];
      if (f[key] === val) delete f[key]; else f[key] = val;
      render();
    }
    function setEnabled(rs, on) {
      const W = w();
      for (const r0 of rs) { const r = SEC.fwRule(W, r0.id); if (r && r.enabled !== on) SEC.fwSet(W, r, { enabled: on }, 'gui'); }
      changed();
    }
    function delRules(rs) {
      if (!rs.length) return;
      ask('Are you sure you want to delete these rules?', () => {
        const W = w();
        for (const r0 of rs) { const r = SEC.fwRule(W, r0.id); if (r) SEC.fwRemove(W, r, 'gui'); }
        S.sel.clear(); S.anchor = S.focusKey = null;
        changed();
      }, { title: 'Delete Rule' });
    }
    function paste(k) {
      const c = S.clip; if (!c || c.dir !== k) return;
      const W = w(), made = [];
      for (const id of c.ids) {
        const r = SEC.fwRule(W, id); if (!r) continue;
        const spec = Object.assign({}, r); delete spec.id; delete spec.created;
        made.push(SEC.fwAdd(W, spec, 'gui').id);
        if (c.cut) SEC.fwRemove(W, r, 'gui');
      }
      if (c.cut) S.clip = null;
      changed(); showRules(k, made);
    }
    function run(id, tg) {
      tg = tg || {};
      const rs = (tg.rules || (S.pane === 'list' ? editRules() : [])).map(r => SEC.fwRule(w(), r.id)).filter(Boolean);
      const node = tg.node || S.at;
      const i = id.indexOf(':'), cmd = i < 0 ? id : id.slice(0, i), arg = i < 0 ? '' : id.slice(i + 1);
      const editable = rs.length > 0 && rs.every(r => isRules(r.dir) && r.dir === S.at);
      switch (cmd) {
        case 'back': if (S.back.length) { S.fwd.push(S.at); go(S.back.pop(), { hist: false }); } return;
        case 'fwd': if (S.fwd.length) { S.back.push(S.at); go(S.fwd.pop(), { hist: false }); } return;
        case 'up': if (NODES[S.at].parent) go(NODES[S.at].parent); return;
        case 'tree': S.tree = !S.tree; render(); return;
        case 'actpane': S.act = !S.act; render(); return;
        case 'refresh': if (node !== S.at) go(node); else refresh(); return;
        case 'help': help(); return;
        case 'exit': closeAll(); if (ctx.close) ctx.close(); return;
        case 'about': about(); return;
        case 'fwprops': fwProps(); return;
        case 'newrule': if (isRules(node)) { if (node !== S.at) go(node); wizard(node); } return;
        case 'fprof': setFilter(node, 'profile', arg); return;
        case 'fstate': setFilter(node, 'state', arg); return;
        case 'fgroup': setFilter(node, 'group', arg); return;
        case 'fclear': if (isRules(node)) { S.filt[node] = {}; render(); } return;
        case 'paste': paste(node); return;
        case 'enable': case 'disable': if (editable) setEnabled(rs, cmd === 'enable'); return;
        case 'cut': case 'copy': if (editable) { S.clip = { ids: rs.map(r => r.id), dir: rs[0].dir, cut: cmd === 'cut' }; render(); } return;
        case 'delete': if (editable) delRules(rs); return;
        case 'props': if (editable && rs.length === 1) ruleProps(rs[0].id); else if (!rs.length && node === 'root') fwProps(); return;
      }
    }

    // ---------- mouse and keyboard ----------
    function paintSel() {
      lv.querySelectorAll('tbody tr').forEach(tr => { const k = dec(tr.dataset.k); tr.classList.toggle('sel', S.sel.has(k)); tr.classList.toggle('fk', S.focusKey === k); });
      renderAct(); tools();
    }
    function openItem(k) { if (isRules(S.at) && S.items.some(i => i.key === k)) ruleProps(k); }
    const below = (k, top) => { let p = NODES[k].parent; while (p) { if (p === top) return true; p = NODES[p].parent; } return false; };
    function toggle(k) {
      if (S.open.has(k)) { S.open.delete(k); if (below(S.at, k)) { go(k); return; } }
      else S.open.add(k);
      render();
    }
    root.querySelector('.mmc-tools').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b && !b.disabled) run(b.dataset.t); });
    const bar = root.querySelector('.mmc-menubar');
    bar.addEventListener('click', e => { const b = e.target.closest('.mb'); if (!b) return; if (MS && MS.bar === b.dataset.mb) closeMenus(); else openBar(b.dataset.mb); });
    bar.addEventListener('mouseover', e => { const b = e.target.closest('.mb'); if (b && MS && MS.bar && MS.bar !== b.dataset.mb) openBar(b.dataset.mb); });

    treeEl.addEventListener('focusin', () => { S.pane = 'tree'; tools(); });
    lv.addEventListener('focusin', () => { S.pane = 'list'; tools(); });
    treeEl.addEventListener('click', e => {
      const tn = e.target.closest('.tn'); if (!tn) return;
      const k = tn.dataset.k;
      if (e.target.closest('[data-tw]') && (NODES[k].kids || []).length) { toggle(k); return; }
      go(k);
    });
    treeEl.addEventListener('dblclick', e => { const tn = e.target.closest('.tn'); if (!tn || e.target.closest('[data-tw]')) return; if ((NODES[tn.dataset.k].kids || []).length) toggle(tn.dataset.k); });
    treeEl.addEventListener('contextmenu', e => {
      e.preventDefault();
      const tn = e.target.closest('.tn'); if (!tn) return;
      treeEl.focus({ preventScroll: true });
      const k = tn.dataset.k; tn.classList.add('ctx');
      openMenu(nodeItems(k), e.clientX, e.clientY, { node: k });
    });
    treeEl.addEventListener('keydown', e => {
      const nodes = [...treeEl.querySelectorAll('.tn')].map(n => n.dataset.k), i = nodes.indexOf(S.at), kids = NODES[S.at].kids || [];
      switch (e.key) {
        case 'ArrowDown': e.preventDefault(); if (i < nodes.length - 1) go(nodes[i + 1]); break;
        case 'ArrowUp': e.preventDefault(); if (i > 0) go(nodes[i - 1]); break;
        case 'ArrowRight': e.preventDefault(); if (kids.length) { if (!S.open.has(S.at)) toggle(S.at); else go(kids[0]); } break;
        case 'ArrowLeft': e.preventDefault(); if (kids.length && S.open.has(S.at)) toggle(S.at); else if (NODES[S.at].parent) go(NODES[S.at].parent); break;
        case 'Home': e.preventDefault(); go('root'); break;
        case 'End': e.preventDefault(); go(nodes[nodes.length - 1]); break;
        case 'Enter': e.preventDefault(); if (kids.length) toggle(S.at); break;
        case 'F10': if (!e.shiftKey) return; // fall through
        case 'ContextMenu': { e.preventDefault(); const tn = treeEl.querySelector('.tn.sel'); if (!tn) return; const r = tn.getBoundingClientRect(); openMenu(nodeItems(S.at), r.left + 30, r.bottom, { node: S.at }); return; }
        default: return;
      }
      const sel = treeEl.querySelector('.tn.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
    });

    lv.addEventListener('click', e => {
      if (e.target.closest('.rz')) return;
      const th = e.target.closest('th[data-col]');
      if (th) { const c = +th.dataset.col; S.sort[S.at] = S.sort[S.at] && S.sort[S.at].col === c ? { col: c, dir: -S.sort[S.at].dir } : { col: c, dir: 1 }; render(); return; }
      if (e.target.closest('thead')) return;
      const tr = e.target.closest('tbody tr');
      if (!tr) { if (!e.ctrlKey && !e.shiftKey) { S.sel.clear(); paintSel(); } return; }
      const k = dec(tr.dataset.k), keys = S.items.map(x => x.key);
      if (e.shiftKey && S.anchor && keys.includes(S.anchor)) { const a = keys.indexOf(S.anchor), b = keys.indexOf(k); if (!e.ctrlKey) S.sel.clear(); keys.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => S.sel.add(x)); }
      else if (e.ctrlKey) { if (S.sel.has(k)) S.sel.delete(k); else S.sel.add(k); S.anchor = k; }
      else { S.sel.clear(); S.sel.add(k); S.anchor = k; }
      S.focusKey = k; paintSel();
    });
    lv.addEventListener('dblclick', e => { const tr = e.target.closest('tbody tr'); if (tr) openItem(dec(tr.dataset.k)); });
    lv.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (e.target.closest('thead')) return;
      lv.focus({ preventScroll: true }); S.pane = 'list';
      const tr = e.target.closest('tbody tr');
      if (tr) {
        const k = dec(tr.dataset.k);
        if (!S.sel.has(k)) { S.sel.clear(); S.sel.add(k); S.anchor = k; }
        S.focusKey = k; paintSel();
        const m = actionMenu(); openMenu(m.list, e.clientX, e.clientY, m.tg);
      } else { S.sel.clear(); paintSel(); openMenu(nodeItems(S.at), e.clientX, e.clientY, { node: S.at }); }
    });
    lv.addEventListener('keydown', e => {
      const keys = S.items.map(x => x.key), i = keys.indexOf(S.focusKey);
      const move = n => {
        if (!keys.length) return;
        n = clamp(n, 0, keys.length - 1); const k = keys[n];
        if (e.shiftKey && S.anchor && keys.includes(S.anchor)) { const a = keys.indexOf(S.anchor); S.sel.clear(); keys.slice(Math.min(a, n), Math.max(a, n) + 1).forEach(x => S.sel.add(x)); }
        else if (!e.ctrlKey) { S.sel.clear(); S.sel.add(k); S.anchor = k; }
        S.focusKey = k; paintSel();
        const tr = lv.querySelector(`tbody tr[data-k="${enc(k)}"]`); if (tr) tr.scrollIntoView({ block: 'nearest' });
      };
      const page = Math.max(1, Math.floor(lv.clientHeight / 22) - 2);
      switch (e.key) {
        case 'ArrowDown': e.preventDefault(); move(i + 1); break;
        case 'ArrowUp': e.preventDefault(); move(i < 0 ? 0 : i - 1); break;
        case 'PageDown': e.preventDefault(); move(i + page); break;
        case 'PageUp': e.preventDefault(); move(i - page); break;
        case 'Home': e.preventDefault(); move(0); break;
        case 'End': e.preventDefault(); move(keys.length - 1); break;
        case ' ': if (e.ctrlKey && S.focusKey) { e.preventDefault(); if (S.sel.has(S.focusKey)) S.sel.delete(S.focusKey); else S.sel.add(S.focusKey); paintSel(); } break;
        case 'a': case 'A': if (e.ctrlKey) { e.preventDefault(); keys.forEach(k => S.sel.add(k)); paintSel(); } break;
        case 'Enter': e.preventDefault(); if (S.sel.size === 1) openItem([...S.sel][0]); else if (S.focusKey) openItem(S.focusKey); break;
        case 'Delete': e.preventDefault(); if (S.sel.size) run('delete'); break;
        case 'Backspace': e.preventDefault(); run('up'); break;
        case 'F10': if (!e.shiftKey) break; // fall through
        case 'ContextMenu': {
          e.preventDefault();
          const tr = S.focusKey && lv.querySelector(`tbody tr[data-k="${enc(S.focusKey)}"]`), r = (tr || lv).getBoundingClientRect();
          if (S.sel.size) { const m = actionMenu(); openMenu(m.list, r.left + 40, tr ? r.bottom : r.top + 30, m.tg); }
          else openMenu(nodeItems(S.at), r.left + 40, r.top + 30, { node: S.at });
          break;
        }
      }
    });
    lv.addEventListener('pointerdown', e => { // column resize
      const rz = e.target.closest('.rz'); if (!rz) return;
      e.preventDefault(); e.stopPropagation();
      const k = S.at, ws = widths(k), i = +rz.dataset.rz, th = rz.parentElement, sx = e.clientX, ow = ws[i];
      rz.setPointerCapture(e.pointerId);
      const mv = ev => { ws[i] = Math.max(36, ow + ev.clientX - sx); th.style.width = ws[i] + 'px'; lv.querySelector('table').style.minWidth = ws.reduce((a, b) => a + b, 0) + 20 + 'px'; };
      const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); rz.removeEventListener('pointercancel', up); };
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up); rz.addEventListener('pointercancel', up);
    });
    function splitter(el, onMove) {
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); el.setPointerCapture(e.pointerId);
        const sx = e.clientX, start = onMove(null);
        const mv = ev => onMove(start, ev.clientX - sx);
        const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
        el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      });
    }
    splitter(root.querySelector('.mmc-split'), (ow, dx) => { if (ow == null) return S.treeW; S.treeW = clamp(ow + dx, 100, Math.max(160, mmc.clientWidth - 260)); treeEl.style.width = S.treeW + 'px'; });
    splitter(root.querySelector('.wf-asplit'), (ow, dx) => { if (ow == null) return S.actW; S.actW = clamp(ow - dx, 120, Math.max(160, mmc.clientWidth - 300)); actEl.style.width = S.actW + 'px'; });

    // overview pages: links and collapsible sections
    ov.addEventListener('click', e => {
      const f = e.target.closest('[data-ovf]');
      if (f) { const k = f.dataset.ovf; if (S.ovFold.has(k)) S.ovFold.delete(k); else S.ovFold.add(k); render(); const b = ov.querySelector(`[data-ovf="${k}"]`); if (b) b.focus(); return; }
      const a = e.target.closest('[data-go]'); if (!a) return;
      e.preventDefault();
      const g = a.dataset.go;
      if (g === 'fwprops') fwProps(); else if (g === 'help') help(); else go(g);
    });
    ov.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-go]')) { e.preventDefault(); e.target.click(); } });

    // the Actions pane
    actEl.addEventListener('click', e => {
      const f = e.target.closest('[data-fold]');
      if (f) { const k = f.dataset.fold; if (S.fold.has(k)) S.fold.delete(k); else S.fold.add(k); renderAct(); const b = actEl.querySelector(`[data-fold="${CSS.escape(k)}"]`); if (b) b.focus(); return; }
      const b = e.target.closest('.wf-ai'); if (!b || b.disabled) return;
      const sec = S.actSecs[+b.dataset.s], it = sec && sec.items[+b.dataset.i]; if (!it) return;
      if (it.sub) {
        const open = MS && MS.from === b; closeMenus(); if (open) return;
        const r = b.getBoundingClientRect(), p = openMenu(it.sub, r.left, r.bottom, sec.tg);
        MS.from = b; b.classList.add('on');
        if (r.left + p.offsetWidth > innerWidth - 2) p.style.left = Math.max(2, r.right - p.offsetWidth) + 'px';
        if (e.detail === 0) { const fi = p.querySelector('.xmi:not([disabled])'); if (fi) fi.focus(); }
        return;
      }
      if (it.id) run(it.id, sec.tg);
    });

    mmc.addEventListener('keydown', e => {
      if (e.key === 'F5') { e.preventDefault(); run('refresh'); }
      else if (e.altKey && !e.ctrlKey && ['f', 'a', 'v', 'h'].includes(e.key.toLowerCase())) { e.preventDefault(); openBar({ f: 'file', a: 'action', v: 'view', h: 'help' }[e.key.toLowerCase()]); const p = MS && MS.levels[0]; const f = p && p.querySelector('.xmi:not([disabled])'); if (f) f.focus(); }
    });
    addEventListener('resize', closeMenus);
    addEventListener('blur', closeMenus);

    render();
    return {
      render,
      closeDialogs: closeAll,
      busy: () => DLGS.length > 0,
      onOpen(arg) {
        if (!w() || !w().fw) return;
        if (arg === 'in' || arg === 'out') { go(arg); setTimeout(() => lv.focus({ preventScroll: true })); return; }
        if (typeof arg === 'string' && /^(fw:)?fw\d+$/.test(arg)) {
          const r = SEC.fwRule(w(), arg.replace(/^fw:/, ''));
          if (r) { go(r.dir); showRules(r.dir, [r.id]); setTimeout(() => lv.focus({ preventScroll: true })); }
          return;
        }
        refresh(); // the window was opened or brought up again: the current view is shown again
      },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.wf = {
    title: TITLE,
    short: 'Windows Firewall',
    icon: APP_ICON,
    size: [0.86, 0.84],
    kind: 'System',
    keywords: ['wf.msc', 'wf', 'firewall', 'windows defender firewall', 'windows firewall', 'defender firewall', 'advanced security', 'firewall rules', 'inbound rules', 'outbound rules', 'port', 'block ip'],
    desktop: true,
    hidden: false,
    mount: (el, ctx) => mount(el, ctx),
  };
})();
