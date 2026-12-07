// taskmgr.js: Task Manager on a coworker's PC, made to look like Windows 11 24H2 (light theme).
// Pages: Processes, Performance, App history, Startup apps, Users, Details, Services, Settings.
// onOpen(arg): 'processes' | 'performance' | 'apphistory' | 'startup' | 'users' | 'details' | 'services' | 'settings'
// Changes go through SEC.endTask / SEC.setStartup / SEC.svcStart...; looks are logged with SEC.pcRead ('procs', 'startup').
// The Services page shows the PC's real services (sec.js). Starting and stopping them needs CompTIA A+ (PERKS('services')).
(function () {
  'use strict';
  window.APPS_EXTRA = window.APPS_EXTRA || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lc = s => String(s ?? '').toLowerCase();
  const r1 = v => Math.round(v * 10) / 10;
  const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const n1 = v => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const n0 = v => Math.round(v).toLocaleString('en-US');
  const DAY = 86400000, HOUR = 3600000;

  // ---------------- icons ----------------
  const S16 = b => `<svg viewBox="0 0 16 16" aria-hidden="true">${b}</svg>`;
  const L = b => S16(`<g fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${b}</g>`);
  const I = {
    menu: L('<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/>'),
    processes: L('<rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/>'),
    performance: L('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M3.5 9h2l1.5-3 2 5 1.5-3h2"/>'),
    apphistory: L('<path d="M2.7 8.6A5.4 5.4 0 1 0 4.2 4.2"/><path d="M2.4 2.6v2.3h2.3"/><path d="M8 5v3.3l2.1 1.3"/>'),
    startup: L('<path d="M2.4 12A6 6 0 1 1 13.6 12"/><path d="M8 9.6l2.7-3"/><circle cx="8" cy="9.9" r=".9"/>'),
    users: L('<circle cx="6" cy="5.5" r="2.3"/><path d="M1.8 13.5c.4-2.6 2.1-4 4.2-4s3.8 1.4 4.2 4"/><circle cx="11.4" cy="6" r="1.8"/><path d="M11.2 9.6c1.7 0 3 1.1 3.3 3.2"/>'),
    details: L('<path d="M5.5 4h9M5.5 8h9M5.5 12h9"/><circle cx="2.5" cy="4" r=".7"/><circle cx="2.5" cy="8" r=".7"/><circle cx="2.5" cy="12" r=".7"/>'),
    services: L('<path d="M3 5h2.4a1.6 1.6 0 1 1 3.2 0H11v2.4a1.6 1.6 0 1 1 0 3.2V13H8.6a1.6 1.6 0 1 0-3.2 0H3v-2.4a1.6 1.6 0 1 0 0-3.2z"/>'),
    settings: L('<circle cx="8" cy="8" r="2.1"/><path d="M6.9 1.6h2.2l.4 1.8 1.3.6 1.6-1 1.5 1.5-1 1.6.6 1.3 1.8.4v2.2l-1.8.4-.6 1.3 1 1.6-1.5 1.5-1.6-1-1.3.6-.4 1.8H6.9l-.4-1.8-1.3-.6-1.6 1-1.5-1.5 1-1.6-.6-1.3-1.8-.4V6.9l1.8-.4.6-1.3-1-1.6 1.5-1.5 1.6 1 1.3-.6z"/>'),
    run: L('<rect x="1.5" y="2.5" width="10" height="9.5" rx="1.3"/><path d="M1.5 5.3h10M12.8 10.2v4.6M10.5 12.5h4.6"/>'),
    end: L('<circle cx="8" cy="8" r="6"/><path d="M3.8 12.2l8.4-8.4"/>'),
    leaf: L('<path d="M3.2 12.8C3 7 6.5 3.4 13.4 2.6c-.4 6.8-3.9 10.4-10.2 10.2z"/><path d="M3.2 12.8L8.6 7.4"/>'),
    view: L('<path d="M1.6 8s2.4-4.4 6.4-4.4S14.4 8 14.4 8s-2.4 4.4-6.4 4.4S1.6 8 1.6 8z"/><circle cx="8" cy="8" r="2"/>'),
    enable: L('<circle cx="8" cy="8" r="6"/><path d="M5.3 8.2l1.9 1.9 3.6-3.8"/>'),
    play: L('<path d="M5 3.2v9.6L12.6 8z"/>'),
    stop: L('<rect x="3.5" y="3.5" width="9" height="9" rx="1"/>'),
    restart: L('<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M11.8 1.8v2.8H9"/>'),
    open: L('<path d="M9.5 2.5h4v4M13.5 2.5L8 8"/><path d="M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3"/>'),
    disc: L('<path d="M6 10l4-4M5 7.5L3.7 8.8a2.3 2.3 0 0 0 3.3 3.3L8.3 11M11 8.5l1.3-1.3A2.3 2.3 0 0 0 9 3.9L7.7 5.2"/>'),
    trash: L('<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.8 9.5h6.4L12 4"/>'),
    search: L('<circle cx="6.8" cy="6.8" r="4.6"/><path d="M10.2 10.2L14 14"/>'),
    chevD: L('<path d="M4.5 6.2L8 9.8l3.5-3.6"/>'),
    chevR: L('<path d="M6.2 4.5L9.8 8l-3.6 3.5"/>'),
    chevU: L('<path d="M4.5 9.8L8 6.2l3.5 3.6"/>'),
    check: L('<path d="M3.2 8.4l3 3 6.6-7.2"/>'),
    back: L('<path d="M13.5 8h-11M6.5 4L2.5 8l4 4"/>'),
    fwd: L('<path d="M2.5 8h11M9.5 4l4 4-4 4"/>'),
    up: L('<path d="M8 13.5v-11M4 6.5l4-4 4 4"/>'),
    refresh: L('<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M11.8 1.8v2.8H9"/>'),
    user: L('<circle cx="8" cy="5.5" r="2.8"/><path d="M2.8 14c.5-3 2.6-4.6 5.2-4.6s4.7 1.6 5.2 4.6"/>'),
  };
  const XSVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M.5.5l9 9M9.5.5l-9 9" stroke="currentColor" stroke-width="1"/></svg>';
  // process icons, in color
  const WINBOX = '<rect x="1.5" y="2.5" width="13" height="11" rx="1.2" fill="#fff" stroke="#7b8796"/><path d="M2.7 2.5h10.6c.7 0 1.2.5 1.2 1.2v1.8h-13V3.7c0-.7.5-1.2 1.2-1.2z" fill="#3c84d6"/>';
  const PI = {
    exe: S16(WINBOX),
    svc: S16(WINBOX + '<circle cx="8.6" cy="9.6" r="2.3" fill="none" stroke="#6b7684" stroke-width="1.6" stroke-dasharray="1.3 .95"/><circle cx="8.6" cy="9.6" r=".9" fill="#6b7684"/>'),
    edge: S16('<path d="M14.6 9.6c0-3.7-2.9-7.6-7-7.6C4 2 1.4 4.6 1.2 7.6 2.3 5.4 4.4 4.6 6.3 4.6c3 0 5.3 1.9 5.3 4.2 0 1.2-.9 2-2.2 2-1.4 0-2.2-.6-2.2-.6s.4 2.8 3.9 2.8c1.6 0 3.5-1.2 3.5-3.4z" fill="#1d9bd9"/><path d="M1.2 7.6C1 11.5 4.2 15 8.3 15c1.6 0 3-.5 4.1-1.3-4.3.9-7.6-1.8-7.6-4.9 0-1.5.8-2.8 2.2-3.5C4.4 5 1.8 6.2 1.2 7.6z" fill="#36c26a"/>'),
    folder: S16('<path d="M1.5 4.2c0-.7.5-1.2 1.2-1.2h3.4l1.4 1.4h5.8c.7 0 1.2.5 1.2 1.2v6.9c0 .7-.5 1.2-1.2 1.2H2.7c-.7 0-1.2-.5-1.2-1.2z" fill="#e9a825"/><path d="M1.5 6.3h13v5.9c0 .7-.5 1.2-1.2 1.2H2.7c-.7 0-1.2-.5-1.2-1.2z" fill="#ffc83d"/>'),
    shield: S16('<path d="M8 1.4l5.6 2v4.3c0 3.3-2.3 5.8-5.6 6.9-3.3-1.1-5.6-3.6-5.6-6.9V3.4z" fill="#2b7bd6"/><path d="M8 1.4v13.2c3.3-1.1 5.6-3.6 5.6-6.9V3.4z" fill="#1b5fae"/>'),
    cloud: S16('<path d="M4.3 12.6a3 3 0 0 1-.4-6 4.3 4.3 0 0 1 8.2 1 2.5 2.5 0 0 1 .3 5z" fill="#1673d6"/>'),
    search: S16('<circle cx="7" cy="7" r="4.2" fill="none" stroke="#1a6dd1" stroke-width="1.7"/><path d="M10.2 10.2l3.6 3.6" stroke="#1a6dd1" stroke-width="2" stroke-linecap="round"/>'),
    start: S16('<rect x="2" y="2" width="5.6" height="5.6" rx=".6" fill="#1f86d9"/><rect x="8.4" y="2" width="5.6" height="5.6" rx=".6" fill="#1a7ad0"/><rect x="2" y="8.4" width="5.6" height="5.6" rx=".6" fill="#156fc6"/><rect x="8.4" y="8.4" width="5.6" height="5.6" rx=".6" fill="#0f62b8"/>'),
    tm: S16('<rect x="1.5" y="2" width="13" height="12" rx="2" fill="#0f5ea8"/><path d="M3.5 11l2.4-3 2 2 2.4-4 1.6 2.6 1.6-1" fill="none" stroke="#9fe6ff" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/>'),
    kd: S16('<rect x="1.5" y="2.5" width="13" height="9" rx="1.2" fill="#e0679a"/><rect x="3" y="4" width="10" height="6" rx=".4" fill="#fff"/><path d="M4.4 5.6h4M4.4 7.4h6M4.4 9h3" stroke="#e0679a" stroke-width=".9"/><path d="M6 13.5h4" stroke="#6b5a64" stroke-width="1.4" stroke-linecap="round"/>'),
    canva: S16('<circle cx="8" cy="8" r="6.6" fill="#19b3c9"/><path d="M10.6 10.3A3.1 3.1 0 1 1 10.4 5.5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'),
    fontz: S16('<rect x="1.5" y="1.5" width="13" height="13" rx="2.6" fill="#d9489f"/><path d="M5.6 12.2V4.4h5M5.6 8.2h4" stroke="#fff" stroke-width="1.7" fill="none"/>'),
    audio: S16('<rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="#f08a24"/><path d="M4 6.5h2l2.6-2.2v7.4L6 9.5H4z" fill="#fff"/><path d="M10.4 6a2.8 2.8 0 0 1 0 4" stroke="#fff" stroke-width="1.1" fill="none" stroke-linecap="round"/>'),
    user: S16('<circle cx="8" cy="8" r="7" fill="#dfe3ea"/><circle cx="8" cy="6.2" r="2.5" fill="#8a94a6"/><path d="M3.6 12.6c.8-2.3 2.4-3.4 4.4-3.4s3.6 1.1 4.4 3.4a6 6 0 0 1-8.8 0z" fill="#8a94a6"/>'),
    gear: S16('<circle cx="8" cy="8" r="4.6" fill="none" stroke="#6b7684" stroke-width="2.4" stroke-dasharray="2 1.6"/><circle cx="8" cy="8" r="3" fill="#fff" stroke="#6b7684"/>'),
    app: S16('<rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="#5b6b7d"/><rect x="4" y="4" width="8" height="8" rx="1.2" fill="#fff" opacity=".9"/>'),
  };
  const PICON = { 'msedge.exe': 'edge', 'explorer.exe': 'folder', 'msmpeng.exe': 'shield', 'securityhealthsystray.exe': 'shield', 'securityhealthservice.exe': 'shield', 'onedrive.exe': 'cloud',
    'searchhost.exe': 'search', 'startmenuexperiencehost.exe': 'start', 'svchost.exe': 'svc', 'taskmgr.exe': 'tm', 'kitchendisplay.exe': 'kd', 'canva.exe': 'canva', 'fontzpro.exe': 'fontz', 'rtkaudueservice64.exe': 'audio', 'rtkaudservice64.exe': 'audio' };
  const picon = exe => PI[PICON[lc(exe)]] || PI.exe;
  const APP_ICON = '<svg viewBox="0 0 32 32"><rect x="3" y="4" width="26" height="24" rx="4.5" fill="#0f5ea8"/><path d="M6 22l5-6.2 4 4.2 5-8.2 3 5 3-2.3V24a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="#3aa0e8" opacity=".55"/><path d="M6 22l5-6.2 4 4.2 5-8.2 3 5 3-2.3" fill="none" stroke="#a6ecff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>';

  // ---------------- static facts ----------------
  const NAV = [['processes', 'Processes'], ['performance', 'Performance'], ['apphistory', 'App history'], ['startup', 'Startup apps'], ['users', 'Users'], ['details', 'Details'], ['services', 'Services']];
  const PAGE_NAMES = Object.fromEntries(NAV.concat([['settings', 'Settings']]));
  const WINNAME = { 'msedge.exe': 'Mochi Co. Intranet - Work - Microsoft Edge', 'explorer.exe': 'Documents - File Explorer', 'taskmgr.exe': 'Task Manager', 'kitchendisplay.exe': 'Kitchen Display - Orders',
    'canva.exe': 'Untitled design - Canva', 'fontzpro.exe': 'FreeFontz Pro 4.2 - Font Manager' };
  const SVCKIDS = { 'Service Host: Local System': ['Windows Update', 'Themes', 'Task Scheduler'], 'Service Host: Network Service': ['DNS Client', 'Cryptographic Services'],
    'Service Host: DCOM Server Process Launcher': ['DCOM Server Process Launcher', 'Remote Procedure Call (RPC)'], 'Service Host: Windows Event Log': ['Windows Event Log'] };
  const SERVICES = [
    ['AppXSvc', '', 'AppX Deployment Service (AppXSVC)', 'Stopped', 'wsappx'], ['AudioEndpointBuilder', '1532', 'Windows Audio Endpoint Builder', 'Running', 'LocalSystemNetworkRestricted'],
    ['Audiosrv', '2876', 'Windows Audio', 'Running', 'LocalServiceNetworkRestricted'], ['BFE', '2984', 'Base Filtering Engine', 'Running', 'LocalServiceNoNetworkFirewall'],
    ['BITS', '', 'Background Intelligent Transfer Service', 'Stopped', 'netsvcs'], ['CryptSvc', '2416', 'Cryptographic Services', 'Running', 'NetworkService'],
    ['DcomLaunch', '920', 'DCOM Server Process Launcher', 'Running', 'DcomLaunch'], ['Dhcp', '1688', 'DHCP Client', 'Running', 'LocalServiceNetworkRestricted'],
    ['Dnscache', '2400', 'DNS Client', 'Running', 'NetworkService'], ['EventLog', '1772', 'Windows Event Log', 'Running', 'LocalServiceNetworkRestricted'],
    ['LanmanServer', '4112', 'Server', 'Running', 'netsvcs'], ['LanmanWorkstation', '2972', 'Workstation', 'Running', 'NetworkService'],
    ['mpssvc', '3460', 'Windows Defender Firewall', 'Running', 'LocalServiceNoNetworkFirewall'], ['Netlogon', '1040', 'Netlogon', 'Running', ''],
    ['RpcSs', '1004', 'Remote Procedure Call (RPC)', 'Running', 'RPCSS'], ['Schedule', '1856', 'Task Scheduler', 'Running', 'netsvcs'],
    ['SecurityHealthService', '5932', 'Windows Security Service', 'Running', ''], ['Spooler', '3628', 'Print Spooler', 'Running', ''],
    ['Themes', '1904', 'Themes', 'Running', 'netsvcs'], ['W32Time', '6128', 'Windows Time', 'Running', 'LocalService'],
    ['WinDefend', '4520', 'Microsoft Defender Antivirus Service', 'Running', ''], ['WinRM', '', 'Windows Remote Management (WS-Management)', 'Stopped', 'NetworkService'],
    ['WSearch', '6420', 'Windows Search', 'Running', ''], ['wuauserv', '6788', 'Windows Update', 'Running', 'netsvcs'],
  ].map(([name, pid, desc, st, grp]) => ({ name, pid, desc, st, grp }));
  const APPHIST = [['Calculator', '0:00:02', '0 MB', '0 MB', '0 MB'], ['Camera', '0:00:00', '0 MB', '0 MB', '0 MB'], ['Clock', '0:00:01', '0.1 MB', '0 MB', '0 MB'],
    ['Feedback Hub', '0:00:00', '0 MB', '0 MB', '0 MB'], ['Get Help', '0:00:03', '0.4 MB', '0 MB', '0 MB'], ['Microsoft Store', '0:00:14', '4.2 MB', '0 MB', '0 MB'],
    ['Microsoft Teams', '0:41:13', '312.4 MB', '0 MB', '0 MB'], ['Notepad', '0:00:06', '0 MB', '0 MB', '0 MB'], ['Photos', '0:00:09', '0.3 MB', '0 MB', '0 MB'],
    ['Settings', '0:00:21', '0.1 MB', '0 MB', '0 MB'], ['Snipping Tool', '0:00:04', '0 MB', '0 MB', '0 MB'], ['Windows Security', '0:00:05', '0 MB', '0 MB', '0 MB'],
    ['Xbox', '0:00:00', '0 MB', '0 MB', '0 MB']];
  const RUNMAP = { 'taskmgr': ['taskmgr'], 'taskmgr.exe': ['taskmgr'], 'ms-settings:': ['settings', 'home'], 'ms-settings:appsfeatures': ['settings', 'apps'], 'ms-settings:installed-apps': ['settings', 'apps'],
    'appwiz.cpl': ['settings', 'apps'], 'control appwiz.cpl': ['settings', 'apps'], 'ms-settings:startupapps': ['settings', 'startup'], 'windowsdefender:': ['winsec'], 'explorer': ['explorer'], 'explorer.exe': ['explorer'] };
  const SEP = { sep: true };
  const HEAT = [[255, 244, 196], [255, 216, 140], [245, 148, 62]];
  function heat(t) {
    t = clamp(t || 0, 0, 1);
    const [a, b, u] = t < 0.5 ? [HEAT[0], HEAT[1], t * 2] : [HEAT[1], HEAT[2], (t - 0.5) * 2];
    return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * u)).join(',')})`;
  }
  // tiles on the Performance page: real Task Manager colors
  const TILES = [
    { id: 'cpu', name: 'CPU', color: '#117dbb', grid: '#d9eaf4', fill: 'rgba(17,125,187,.10)' },
    { id: 'mem', name: 'Memory', color: '#8b12ae', grid: '#ecdef0', fill: 'rgba(139,18,174,.10)' },
    { id: 'disk', name: 'Disk 0 (C:)', color: '#4da60c', grid: '#dcefcf', fill: 'rgba(77,166,12,.10)' },
    { id: 'net', name: 'Ethernet', color: '#a74f01', grid: '#f2e0d1', fill: 'rgba(167,79,1,.10)' },
    { id: 'gpu', name: 'GPU 0', color: '#1a73c8', grid: '#d8e6f5', fill: 'rgba(26,115,200,.10)' },
  ];
  const CPU_NAME = '11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz', GPU_NAME = 'Intel(R) Iris(R) Xe Graphics';

  function mount(root, ctx) {
    const W = () => ctx.world();
    const getPc = () => { try { return (ctx.pc && ctx.pc()) || null; } catch (e) { return null; } };
    const S = {
      page: 'processes', sel: null, ctxKey: null, exp: new Set(), q: '', nav: 'auto', group: true, speed: 1000, eff: new Set(), res: { mem: 'v', disk: 'v', net: 'v' },
      sort: { processes: null, users: null, details: { col: 'name', dir: 1 }, startup: { col: 'name', dir: 1 }, services: { col: 'name', dir: 1 }, apphistory: { col: 'name', dir: 1 } },
      perf: 'cpu', startPage: 'processes', opts: { top: false, minUse: false, hideMin: true, fullName: false, histAll: false, askEff: true }, prio: new Map(), order: '', suspended: false,
    };
    const vals = new Map(), tot = { cpu: 0, mem: 0, disk: 0, net: 0 };
    let H = { cpu: [], mem: [], disk: [], net: [], gpu: [], spd: [] }, samples = 0;
    const boot = { n: -1, t: 0 };
    let bsodOn = false, timer = null, noteT = null;

    root.innerHTML = `<div class="tm" tabindex="-1">
      <div class="tm-top"><label class="tm-sbox"><i>${I.search}</i><input type="text" placeholder="Type a name, publisher, or PID to search" aria-label="Type a name, publisher, or PID to search" spellcheck="false" autocomplete="off"></label></div>
      <div class="tm-main">
        <nav class="tm-nav" aria-label="Navigation">
          <button class="tm-ni tm-ham" data-nav="ham" title="Open Navigation" aria-label="Open Navigation"><i>${I.menu}</i></button>
          ${NAV.map(([k, l]) => `<button class="tm-ni" data-nav="${k}" title="${l}"><i>${I[k]}</i><span>${l}</span></button>`).join('')}
          <span class="tm-nsp"></span>
          <button class="tm-ni" data-nav="settings" title="Settings"><i>${I.settings}</i><span>Settings</span></button>
        </nav>
        <section class="tm-page"></section>
      </div>
      <div class="tm-note" hidden></div>
    </div>`;
    const tmEl = root.querySelector('.tm'), pageEl = root.querySelector('.tm-page'), navEl = root.querySelector('.tm-nav'), sIn = root.querySelector('.tm-sbox input'), noteEl = root.querySelector('.tm-note');

    // ---------------- data ----------------
    const tmPid = pc => { let p = 12884; while (pc.procs.some(x => x.pid === p)) p += 4; return p; };
    function viewProcs(pc) { // the PC's processes plus Task Manager itself (it's running, after all)
      if (!pc) return [];
      return pc.procs.concat([{ pid: tmPid(pc), name: 'Task Manager', exe: 'Taskmgr.exe', group: 'app', cpu: 0.8, mem: 31.6, disk: 0.1, net: 0, user: pc.user, publisher: 'Microsoft Corporation',
        path: 'C:\\Windows\\System32\\Taskmgr.exe', desc: 'Task Manager', status: '', crit: false, bad: false, synthetic: true }]);
    }
    function wiggle(pc) {
      const R = Math.random;
      const ps = viewProcs(pc);
      let mem = 0, disk = 0, net = 0;
      for (const p of ps) {
        let cpu = p.cpu > 0 ? p.cpu * (0.8 + R() * 0.4) : (R() < 0.04 ? 0.1 : 0);
        if (p.cpu > 40) cpu = clamp(p.cpu + (R() - 0.5) * 5, 0, 99);
        const v = { cpu: r1(cpu), mem: r1(p.mem * (0.996 + R() * 0.008)), disk: p.disk > 0 ? r1(p.disk * (0.4 + R() * 1.2)) : (R() < 0.02 ? 0.1 : 0), net: p.net > 0 ? r1(p.net * (0.6 + R() * 0.8)) : 0 };
        vals.set(p.pid, v); mem += v.mem; disk += v.disk; net += v.net;
      }
      tot.cpu = Math.round(clamp(SEC.pcCpu(pc) + (R() - 0.5) * 3, 1, 100));
      tot.mem = Math.round(clamp((mem + 4300 + (R() - 0.5) * 30) / ((pc.ram || 16) * 1024) * 100, 1, 99));
      tot.disk = Math.round(clamp(disk * 2 + R() * 1.4, 0, 100));
      tot.net = net > 5 ? 1 : 0;
      tot.memMB = mem + 4300; tot.diskMB = disk; tot.netMb = net;
    }
    const V = p => vals.get(p.pid) || { cpu: p.cpu, mem: p.mem, disk: p.disk, net: p.net };
    function ensureBoot(pc) {
      if (boot.n === pc.boots) return;
      boot.t = boot.n === -1 && !pc.boots ? Date.now() - (2 * DAY + 4 * HOUR + (hash(pc.name) % 3600) * 1000) : Date.now();
      boot.n = pc.boots;
    }
    function sample(pc) {
      const push = (a, v) => { a.push(v); if (a.length > 61) a.shift(); };
      const R = Math.random;
      push(H.cpu, tot.cpu);
      push(H.mem, tot.mem);
      push(H.disk, clamp(tot.disk + (R() < 0.08 ? R() * 12 : 0), 0, 100));
      push(H.net, Math.round(6 + R() * 18 + (tot.netMb || 0) * 1000 * (0.7 + R() * 0.6)));
      push(H.gpu, Math.round(1 + R() * 3));
      push(H.spd, tot.cpu > 60 ? 3.85 + R() * 0.2 : 1.3 + R() * 1.6);
      samples++;
    }
    function heatOf(c, v, pc) {
      if (c === 'cpu') return heat(Math.pow(v / 90, 0.65));
      if (c === 'mem') return heat(Math.pow(v / ((pc.ram || 16) * 1024) * 100 / 20, 0.6));
      return heat(Math.pow(v / 40, 0.5));
    }
    function fmt(c, v, pc) {
      if (c === 'cpu') return v < 0.05 ? '0%' : n1(v) + '%';
      if (c === 'mem') return S.res.mem === 'p' ? n1(v / ((pc.ram || 16) * 1024) * 100) + '%' : (v < 0.05 ? '0 MB' : n1(v) + ' MB');
      if (c === 'disk') return S.res.disk === 'p' ? (v < 0.05 ? '0%' : n1(v / 5) + '%') : (v < 0.05 ? '0 MB/s' : n1(v) + ' MB/s');
      return S.res.net === 'p' ? (v < 0.05 ? '0%' : n1(v / 10) + '%') : (v < 0.05 ? '0 Mbps' : n1(v) + ' Mbps');
    }
    function kids(p) {
      if (p.group === 'app') return [WINNAME[lc(p.exe)] || p.name];
      if (lc(p.exe) === 'svchost.exe') return SVCKIDS[p.name] || [];
      return [];
    }
    function userName(pc) {
      const u = window.AD && AD.user ? AD.user(W(), pc.user) : null;
      const n = (u && (u.display || u.name)) || pc.user;
      return S.opts.fullName ? `${n} (MOCHI\\${pc.user})` : n;
    }
    function selProc() {
      const m = /^(?:p|w|d|up):(\d+)/.exec(S.sel || ''); if (!m) return null;
      return viewProcs(getPc()).find(p => p.pid === +m[1]) || null;
    }
    function selStartup() { const pc = getPc(); const m = /^s:(.+)$/.exec(S.sel || ''); return pc && m ? pc.startup.find(s => s.id === m[1]) || null : null; }
    const GRP = { 'svchost.exe': 1 };
    function liveServices() {
      const pc = getPc();
      if (!pc || !window.SEC || !SEC.svcsOf) return SERVICES;
      return SEC.svcsOf(pc).map(s => { const g = /-k (\w+)/.exec(s.path || ''); return { name: s.id, pid: s.status === 'Running' && s.pid ? String(s.pid) : '', desc: s.name, st: s.status, grp: g ? g[1] : '', live: s }; });
    }
    function selService() { const m = /^sv:(.+)$/.exec(S.sel || ''); return m ? liveServices().find(s => s.name === m[1]) || null : null; }
    function matchQ(...fields) { const q = lc(S.q.trim()); return !q || fields.some(f => lc(f).includes(q)); }
    function cmdPath(cmd) {
      const s = String(cmd || '').trim();
      const p = s[0] === '"' ? s.slice(1, s.indexOf('"', 1)) : s.split(/\s+/)[0];
      return p.replace(/%windir%/i, 'C:\\Windows').replace(/%programfiles%/i, 'C:\\Program Files');
    }
    const procFile = p => ({ path: p.path, publisher: p.publisher, desc: p.bad ? '' : p.desc, bad: p.bad, ver: !p.bad });
    function startupFile(s, pc) {
      const path = cmdPath(s.cmd), exe = path.split('\\').pop();
      const pr = pc.procs.find(p => lc(p.exe) === lc(exe));
      return { path, publisher: s.publisher, desc: s.bad ? '' : (pr ? pr.desc : s.name), bad: s.bad, ver: !s.bad };
    }

    // ---------------- shell: nav, search, notes ----------------
    function navState() {
      const wide = tmEl.clientWidth >= 1000;
      const open = S.nav === 'open' || (S.nav === 'auto' && wide);
      tmEl.classList.toggle('tm-navopen', open);
      tmEl.classList.toggle('tm-navov', open && tmEl.clientWidth < 700);
      navEl.querySelectorAll('[data-nav]').forEach(b => { const on = b.dataset.nav === S.page; b.classList.toggle('on', on); if (b.dataset.nav !== 'ham') b.setAttribute('aria-current', on ? 'page' : 'false'); });
    }
    navEl.addEventListener('click', e => {
      const b = e.target.closest('[data-nav]'); if (!b) return;
      if (b.dataset.nav === 'ham') { S.nav = tmEl.classList.contains('tm-navopen') ? 'closed' : 'open'; navState(); return; }
      if (tmEl.classList.contains('tm-navov')) S.nav = 'closed';
      go(b.dataset.nav);
    });
    sIn.addEventListener('input', () => { S.q = sIn.value; fillCurrent(); });
    sIn.addEventListener('keydown', e => {
      if (e.key === 'Escape' && sIn.value) { e.stopPropagation(); sIn.value = ''; S.q = ''; fillCurrent(); }
      if (e.key === 'ArrowDown' || e.key === 'Enter') { const g = pageEl.querySelector('.tm-grid'); if (g) { e.preventDefault(); g.focus(); if (!S.sel) moveSel(1); } }
    });
    function note(text) {
      noteEl.textContent = text; noteEl.hidden = false; noteEl.classList.remove('out');
      clearTimeout(noteT); noteT = setTimeout(() => { noteEl.classList.add('out'); noteT = setTimeout(() => { noteEl.hidden = true; }, 300); }, 2600);
    }
    if (window.ResizeObserver) new ResizeObserver(() => { navState(); if (S.page === 'performance') drawPerf(); }).observe(tmEl);

    // ---------------- pages ----------------
    const btn = (id, icon, label, o) => `<button class="tm-cb${o && o.drop ? ' drop' : ''}" data-cmd="${id}"${o && o.dis ? ' disabled' : ''} title="${esc(label)}"><i>${I[icon]}</i><span>${esc(label)}</span>${o && o.drop ? `<i class="tm-cbd">${I.chevD}</i>` : ''}</button>`;
    const CSEP = '<span class="tm-csep"></span>';
    const head = (title, cmds, extra) => `<div class="tm-ph"><h1>${esc(title)}</h1><div class="tm-cmds">${cmds}</div></div>${extra || ''}`;
    const RUN = btn('run', 'run', 'Run new task');
    function go(page, opt) {
      if (!PAGE_NAMES[page]) page = 'processes';
      closeMenu();
      S.page = page; S.sel = (opt && opt.sel) || null; S.order = '';
      renderPage();
      looked();
      if (opt && opt.sel) { const r = pageEl.querySelector(`tr[data-k="${CSS.escape(opt.sel)}"]`); if (r) r.scrollIntoView({ block: 'center' }); const g = pageEl.querySelector('.tm-grid'); if (g) g.focus({ preventScroll: true }); }
    }
    function looked() { // the "checked your work" log for the grader
      if (!getPc()) return;
      if (S.page === 'processes' || S.page === 'details') SEC.pcRead(W(), ctx.machine, 'procs', 'gui');
      if (S.page === 'startup') SEC.pcRead(W(), ctx.machine, 'startup', 'gui');
    }
    function renderPage() {
      navState();
      pageEl.className = 'tm-page tm-pg-' + S.page;
      const pc = getPc();
      if (!pc) { pageEl.innerHTML = head(PAGE_NAMES[S.page], '') + '<p class="tm-empty">Task Manager can\'t read this computer right now.</p>'; return; }
      ensureBoot(pc);
      if (!vals.size) wiggle(pc);
      ({ processes: pgProcesses, performance: pgPerf, apphistory: pgAppHist, startup: pgStartup, users: pgUsers, details: pgDetails, services: pgServices, settings: pgSettings })[S.page](pc);
      syncCmds();
    }
    function fillCurrent() {
      const f = { processes: fillProcesses, users: fillUsers, details: fillDetails, startup: fillStartup, services: fillServices, apphistory: fillAppHist }[S.page];
      if (f) f(); else renderPage();
    }
    function syncCmds() {
      const p = selProc(), s = selStartup(), sv = selService();
      const set = (id, dis) => pageEl.querySelectorAll(`[data-cmd="${id}"]`).forEach(b => { b.disabled = dis; });
      set('end', !p || (S.page === 'users' && !/^up:/.test(S.sel || '')));
      set('eff', !p || p.group === 'win' || p.synthetic);
      pageEl.querySelectorAll('[data-cmd="eff"]').forEach(b => b.classList.toggle('on', !!p && S.eff.has(p.pid)));
      set('enable', !s || s.enabled); set('disable', !s || !s.enabled);
      set('svstart', !sv || sv.st === 'Running'); set('svstop', !sv || sv.st !== 'Running' || !!(sv.live && sv.live.noStop)); set('svrestart', !sv || sv.st !== 'Running' || !!(sv.live && sv.live.noStop));
    }
    const arrow = (sort, col) => sort && sort.col === col ? `<i class="tm-sa">${sort.dir > 0 ? I.chevU : I.chevD}</i>` : '';
    const grid = (cls, cols, label) => `<div class="tm-grid" tabindex="0" role="treegrid" aria-label="${esc(label)}"><table class="tm-t ${cls}"><colgroup>${cols.map(w => `<col${w ? ` style="width:${w}px"` : ''}>`).join('')}</colgroup><thead></thead><tbody></tbody></table></div>`;
    function sortBy(list, sort, keyOf, tie) {
      if (!sort) return list;
      return list.slice().sort((a, b) => {
        const x = keyOf(a, sort.col), y = keyOf(b, sort.col);
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { sensitivity: 'base', numeric: true });
        return sort.dir * c || (tie ? tie(a, b) : 0);
      });
    }
    function setBody(html, emptyCols) {
      const tb = pageEl.querySelector('.tm-grid tbody'); if (!tb) return;
      tb.innerHTML = html || `<tr class="tm-none"><td colspan="${emptyCols}">${S.q.trim() ? 'No results found.' : ''}</td></tr>`;
    }

    // ----- Processes -----
    const totHead = (pc, first) => {
      const so = S.sort[S.page];
      const hc = (v, a, b) => v >= b ? ' tm-hot2' : v >= a ? ' tm-hot1' : '';
      return `<tr>${first.map(([c, l]) => `<th data-col="${c}" class="tm-thn">${arrow(so, c)}<span class="tm-thv"></span><span class="tm-thl">${l}</span></th>`).join('')}
        <th data-col="cpu" class="num${hc(tot.cpu, 75, 90)}">${arrow(so, 'cpu')}<span class="tm-thv" data-tot="cpu">${tot.cpu}%</span><span class="tm-thl">CPU</span></th>
        <th data-col="mem" class="num${hc(tot.mem, 70, 85)}">${arrow(so, 'mem')}<span class="tm-thv" data-tot="mem">${tot.mem}%</span><span class="tm-thl">Memory</span></th>
        <th data-col="disk" class="num${hc(tot.disk, 70, 90)}">${arrow(so, 'disk')}<span class="tm-thv" data-tot="disk">${tot.disk}%</span><span class="tm-thl">Disk</span></th>
        <th data-col="net" class="num${hc(tot.net, 70, 90)}">${arrow(so, 'net')}<span class="tm-thv" data-tot="net">${tot.net}%</span><span class="tm-thl">Network</span></th></tr>`;
    };
    const numCells = (pc, v) => ['cpu', 'mem', 'disk', 'net'].map(c => `<td class="num" data-v="${c}" style="background-color:${heatOf(c, v[c], pc)}">${fmt(c, v[c], pc)}</td>`).join('');
    const blankCells = () => ['cpu', 'mem', 'disk', 'net'].map(() => `<td class="num" style="background-color:${heat(0)}"></td>`).join('');
    const rowAttrs = (k, extra) => `data-k="${esc(k)}" class="tm-r${S.sel === k ? ' sel' : ''}${S.ctxKey === k ? ' ctx' : ''}${extra ? ' ' + extra : ''}" role="row" aria-selected="${S.sel === k}"`;
    function statusHTML(p) {
      const parts = [];
      if (S.eff.has(p.pid)) parts.push(`<span class="tm-leaf" title="Efficiency mode">${I.leaf}</span>`);
      if (p.status && (p.status !== 'Suspended' || S.suspended)) parts.push(esc(p.status));
      return parts.join(' ');
    }
    function procRow(pc, p) {
      const k = 'p:' + p.pid, ks = kids(p), open = S.exp.has(p.pid);
      let h = `<tr ${rowAttrs(k)} data-pid="${p.pid}"${ks.length ? ` aria-expanded="${open}"` : ''}>
        <td class="tm-nm"><span class="tm-tw">${ks.length ? `<button class="tm-chev${open ? ' open' : ''}" data-tw="${p.pid}" tabindex="-1" aria-label="${open ? 'Collapse' : 'Expand'}">${I.chevR}</button>` : ''}</span><i class="tm-pi">${picon(p.exe)}</i><span class="tm-pn">${esc(p.name)}</span></td>
        <td class="tm-st">${statusHTML(p)}</td>${numCells(pc, V(p))}</tr>`;
      if (ks.length && open) ks.forEach((n, i) => {
        const kk = `w:${p.pid}:${i}`;
        h += `<tr ${rowAttrs(kk, 'tm-kid')} data-pid="${p.pid}"><td class="tm-nm"><span class="tm-tw"></span><span class="tm-kin"><i class="tm-pi">${p.group === 'app' ? picon(p.exe) : PI.gear}</i><span class="tm-pn">${esc(n)}</span></span></td><td></td>${blankCells()}</tr>`;
      });
      return h;
    }
    function procList(pc) {
      const list = viewProcs(pc).filter(p => matchQ(p.name, p.exe, p.publisher, p.pid, p.desc));
      const so = S.sort.processes;
      return so ? sortBy(list, so, (p, c) => c === 'name' ? p.name : c === 'status' ? (S.eff.has(p.pid) ? 'Efficiency mode' : p.status || '') : V(p)[c], (a, b) => a.name.localeCompare(b.name) || a.pid - b.pid)
        : list.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.pid - b.pid);
    }
    function pgProcesses(pc) {
      pageEl.innerHTML = head('Processes', RUN + CSEP + btn('end', 'end', 'End task', { dis: true }) + btn('eff', 'leaf', 'Efficiency mode', { dis: true }) + btn('view', 'view', 'View', { drop: true }))
        + grid('tm-tp', [null, 92, 66, 90, 78, 78], 'Processes');
      fillProcesses();
    }
    function fillProcesses() {
      const pc = getPc(), t = pageEl.querySelector('.tm-tp'); if (!pc || !t) return;
      t.tHead.innerHTML = totHead(pc, [['name', 'Name'], ['status', 'Status']]);
      const list = procList(pc);
      let h = '';
      if (S.group) {
        for (const [g, label] of [['app', 'Apps'], ['bg', 'Background processes'], ['win', 'Windows processes']]) {
          const arr = list.filter(p => p.group === g); if (!arr.length) continue;
          h += `<tr class="tm-grp"><td class="tm-nm" colspan="2"><span class="tm-gl">${label} (${arr.length})</span></td>${blankCells()}</tr>` + arr.map(p => procRow(pc, p)).join('');
        }
      } else h = list.map(p => procRow(pc, p)).join('');
      setBody(h, 6);
      S.order = list.map(p => p.pid).join(',');
      syncCmds();
    }

    // ----- Users -----
    function pgUsers(pc) {
      pageEl.innerHTML = head('Users', RUN + CSEP + btn('disc', 'disc', 'Disconnect', { dis: true }) + btn('end', 'end', 'End task', { dis: true })) + grid('tm-tu', [null, 92, 66, 90, 78, 78], 'Users');
      fillUsers();
    }
    function fillUsers() {
      const pc = getPc(), t = pageEl.querySelector('.tm-tu'); if (!pc || !t) return;
      t.tHead.innerHTML = totHead(pc, [['name', 'User'], ['status', 'Status']]);
      const mine = viewProcs(pc).filter(p => lc(p.user) === lc(pc.user));
      const k = 'u:' + pc.user, open = S.exp.has('u');
      const sum = c => r1(mine.reduce((s, p) => s + V(p)[c], 0));
      const v = { cpu: sum('cpu'), mem: sum('mem'), disk: sum('disk'), net: sum('net') };
      let h = '';
      if (matchQ(userName(pc), pc.user)) {
        h = `<tr ${rowAttrs(k)} data-user="1" aria-expanded="${open}"><td class="tm-nm"><span class="tm-tw"><button class="tm-chev${open ? ' open' : ''}" data-tw="u" tabindex="-1" aria-label="Expand">${I.chevR}</button></span><i class="tm-pi">${PI.user}</i><span class="tm-pn">${esc(userName(pc))} (${mine.length})</span></td><td class="tm-st"></td>${numCells(pc, v)}</tr>`;
        if (open) h += mine.slice().sort((a, b) => a.name.localeCompare(b.name)).map(p => `<tr ${rowAttrs('up:' + p.pid, 'tm-kid')} data-pid="${p.pid}"><td class="tm-nm"><span class="tm-tw"></span><span class="tm-kin"><i class="tm-pi">${picon(p.exe)}</i><span class="tm-pn">${esc(p.name)}</span></span></td><td class="tm-st">${statusHTML(p)}</td>${numCells(pc, V(p))}</tr>`).join('');
      }
      setBody(h, 6);
      syncCmds();
    }

    // ----- Details -----
    const DCOLS = [['name', 'Name', 190], ['pid', 'PID', 64], ['status', 'Status', 84], ['user', 'User name', 130], ['cpu', 'CPU', 52], ['mem', 'Memory (active private working set)', 120], ['arch', 'Architecture', 92], ['desc', 'Description', null]];
    function pgDetails(pc) {
      pageEl.innerHTML = head('Details', RUN + CSEP + btn('end', 'end', 'End task', { dis: true }) + btn('eff', 'leaf', 'Efficiency mode', { dis: true })) + grid('tm-td2', DCOLS.map(c => c[2]), 'Details');
      fillDetails();
    }
    const dval = (p, c) => ({ name: p.exe, pid: p.pid, status: p.status === 'Suspended' ? 'Suspended' : 'Running', user: p.user, cpu: Math.round(V(p).cpu), mem: V(p).mem, arch: 'x64', desc: p.desc })[c];
    function fillDetails() {
      const pc = getPc(), t = pageEl.querySelector('.tm-td2'); if (!pc || !t) return;
      const so = S.sort.details;
      t.tHead.innerHTML = `<tr>${DCOLS.map(([c, l]) => `<th data-col="${c}" class="${['pid', 'cpu', 'mem'].includes(c) ? 'num' : ''}">${arrow(so, c)}<span class="tm-thl">${esc(l)}</span></th>`).join('')}</tr>`;
      const list = sortBy(viewProcs(pc).filter(p => matchQ(p.exe, p.name, p.publisher, p.pid, p.desc, p.user)), so, dval, (a, b) => a.pid - b.pid);
      setBody(list.map(p => `<tr ${rowAttrs('d:' + p.pid)} data-pid="${p.pid}"><td class="tm-nm"><i class="tm-pi">${picon(p.exe)}</i><span class="tm-pn">${esc(p.exe)}</span></td><td class="num">${p.pid}</td><td>${dval(p, 'status')}</td><td>${esc(p.user)}</td><td class="num" data-dv="cpu">${String(Math.round(V(p).cpu)).padStart(2, '0')}</td><td class="num" data-dv="mem">${n0(V(p).mem * 1024)} K</td><td>x64</td><td>${esc(p.desc)}</td></tr>`).join(''), 8);
      S.order = list.map(p => p.pid).join(',');
      syncCmds();
    }

    // ----- Startup apps -----
    function pgStartup(pc) {
      pageEl.innerHTML = head('Startup apps', RUN + CSEP + btn('enable', 'enable', 'Enable', { dis: true }) + btn('disable', 'end', 'Disable', { dis: true }) + btn('sprops', 'details', 'Properties', { dis: true }),
        '<div class="tm-bios">Last BIOS time: <b>4.3 seconds</b></div>') + grid('tm-ts', [null, 200, 110, 130], 'Startup apps');
      fillStartup();
    }
    function fillStartup() {
      const pc = getPc(), t = pageEl.querySelector('.tm-ts'); if (!pc || !t) return;
      const so = S.sort.startup;
      t.tHead.innerHTML = `<tr>${[['name', 'Name'], ['pub', 'Publisher'], ['status', 'Status'], ['impact', 'Startup impact']].map(([c, l]) => `<th data-col="${c}">${arrow(so, c)}<span class="tm-thl">${l}</span></th>`).join('')}</tr>`;
      const key = (s, c) => ({ name: s.name, pub: s.publisher || '', status: s.enabled ? 'Enabled' : 'Disabled', impact: ['High', 'Medium', 'Low', 'None', 'Not measured'].indexOf(s.impact) })[c];
      const list = sortBy(pc.startup.filter(s => matchQ(s.name, s.publisher, s.cmd)), so, key);
      setBody(list.map(s => {
        const exe = cmdPath(s.cmd).split('\\').pop();
        return `<tr ${rowAttrs('s:' + s.id)}><td class="tm-nm"><i class="tm-pi">${s.broken ? '' : picon(exe)}</i><span class="tm-pn">${esc(s.name)}</span></td><td>${esc(s.publisher)}</td><td>${s.enabled ? 'Enabled' : 'Disabled'}</td><td>${esc(s.impact)}</td></tr>`;
      }).join(''), 4);
      const sp = pageEl.querySelector('[data-cmd="sprops"]'); if (sp) sp.disabled = !selStartup();
      syncCmds();
    }
    function setStartup(s, on) {
      SEC.setStartup(W(), ctx.machine, s.id, on, 'gui'); ctx.changed();
      fillStartup();
    }

    // ----- Services -----
    function pgServices() {
      pageEl.innerHTML = head('Services', RUN + CSEP + btn('svstart', 'play', 'Start', { dis: true }) + btn('svstop', 'stop', 'Stop', { dis: true }) + btn('svrestart', 'restart', 'Restart', { dis: true }) + CSEP + btn('svopen', 'open', 'Open services'))
        + grid('tm-tsv', [190, 64, null, 84, 200], 'Services');
      fillServices();
    }
    function fillServices() {
      const t = pageEl.querySelector('.tm-tsv'); if (!t) return;
      const so = S.sort.services;
      t.tHead.innerHTML = `<tr>${[['name', 'Name'], ['pid', 'PID'], ['desc', 'Description'], ['st', 'Status'], ['grp', 'Group']].map(([c, l]) => `<th data-col="${c}" class="${c === 'pid' ? 'num' : ''}">${arrow(so, c)}<span class="tm-thl">${l}</span></th>`).join('')}</tr>`;
      const list = sortBy(liveServices().filter(s => matchQ(s.name, s.desc, s.pid, s.grp)), so, (s, c) => c === 'pid' ? (+s.pid || 0) : s[c]);
      setBody(list.map(s => `<tr ${rowAttrs('sv:' + s.name)}><td class="tm-nm"><i class="tm-pi">${PI.gear}</i><span class="tm-pn">${esc(s.name)}</span></td><td class="num">${esc(s.pid)}</td><td>${esc(s.desc)}</td><td>${s.st}</td><td>${esc(s.grp)}</td></tr>`).join(''), 5);
      syncCmds();
    }

    // ----- App history -----
    function pgAppHist() {
      const since = new Date(Date.now() - 30 * DAY);
      pageEl.innerHTML = head('App history', RUN + CSEP + btn('delhist', 'trash', 'Delete usage history'),
        `<p class="tm-sub">Resource usage since ${since.getMonth() + 1}/${since.getDate()}/${since.getFullYear()} for current user account.</p>`) + grid('tm-tah', [null, 100, 100, 130, 100], 'App history');
      fillAppHist();
    }
    function fillAppHist() {
      const t = pageEl.querySelector('.tm-tah'); if (!t) return;
      const so = S.sort.apphistory;
      t.tHead.innerHTML = `<tr>${[['name', 'Name'], ['cpu', 'CPU time'], ['net', 'Network'], ['met', 'Metered network'], ['tile', 'Tile updates']].map(([c, l], i) => `<th data-col="${c}" class="${i ? 'num' : ''}">${arrow(so, c)}<span class="tm-thl">${l}</span></th>`).join('')}</tr>`;
      const idx = { name: 0, cpu: 1, net: 2, met: 3, tile: 4 };
      const list = sortBy(APPHIST.filter(a => matchQ(a[0])), so, (a, c) => c === 'name' ? a[0] : parseFloat(a[idx[c]].replace(/:/g, '')) || 0);
      setBody(list.map((a, i) => `<tr ${rowAttrs('h:' + a[0])}><td class="tm-nm"><i class="tm-pi">${PI.app}</i><span class="tm-pn">${esc(a[0])}</span></td>${a.slice(1).map(x => `<td class="num">${x}</td>`).join('')}</tr>`).join(''), 5);
    }

    // ----- Performance -----
    function pgPerf(pc) {
      pageEl.innerHTML = head('Performance', RUN) + `<div class="tm-perf">
        <div class="tm-tiles" role="listbox" aria-label="Performance">${TILES.map(t => `<button class="tm-tile${S.perf === t.id ? ' on' : ''}" data-tile="${t.id}" role="option" aria-selected="${S.perf === t.id}"><canvas class="tm-mini" style="--c:${t.color}"></canvas><span><b>${esc(t.name)}</b><small data-sub="${t.id}"></small></span></button>`).join('')}</div>
        <div class="tm-pd"></div></div>`;
      perfDetail(pc);
    }
    function perfDetail(pc) {
      const t = TILES.find(x => x.id === S.perf), d = pageEl.querySelector('.tm-pd'); if (!d) return;
      const model = { cpu: CPU_NAME, mem: (pc.ram || 16) + '.0 GB', disk: 'SSD (NVMe)', net: 'Intel(R) Ethernet Connection (16) I219-LM', gpu: GPU_NAME }[t.id];
      const glabel = { cpu: '% Utilization', mem: 'Memory usage', disk: 'Active time', net: 'Throughput', gpu: '3D' }[t.id];
      d.innerHTML = `<div class="tm-pdh"><h2>${esc(t.name.replace(/ \(C:\)$/, ''))}</h2><span>${esc(model)}</span></div>
        <div class="tm-gl"><span>${glabel}</span><span data-gmax></span></div>
        <div class="tm-gbox" style="border-color:${t.color}"><canvas class="tm-big"></canvas></div>
        <div class="tm-gl"><span>60 seconds</span><span>0</span></div>
        <div class="tm-stats"><div class="tm-sl"></div><dl class="tm-sr">${facts(pc, t.id)}</dl></div>`;
      drawPerf();
    }
    function facts(pc, id) {
      const ip = (window.SEC && SEC.IP && SEC.IP[pc.name]) || '10.0.0.50';
      const F = {
        cpu: [['Base speed:', '2.40 GHz'], ['Sockets:', '1'], ['Cores:', String(pc.cores || 4)], ['Logical processors:', String((pc.cores || 4) * 2)], ['Virtualization:', 'Enabled'], ['L1 cache:', '320 KB'], ['L2 cache:', '5.0 MB'], ['L3 cache:', '8.0 MB']],
        mem: [['Speed:', '3200 MT/s'], ['Slots used:', '2 of 2'], ['Form factor:', 'SODIMM'], ['Hardware reserved:', '284 MB']],
        disk: [['Capacity:', '477 GB'], ['Formatted:', '476 GB'], ['System disk:', 'Yes'], ['Page file:', 'Yes'], ['Type:', 'SSD (NVMe)']],
        net: [['Adapter name:', 'Ethernet'], ['DNS name:', 'mochi.local'], ['Connection type:', 'Ethernet'], ['IPv4 address:', ip], ['IPv6 address:', 'fe80::' + (hash(pc.name) % 65535).toString(16) + ':9c1e:4b2a:' + (hash(pc.name + 'x') % 65535).toString(16) + '%5']],
        gpu: [['Driver version:', '31.0.101.5590'], ['Driver date:', '6/18/2026'], ['DirectX version:', '12 (FL 12.1)'], ['Physical location:', 'PCI bus 0, device 2, function 0'], ['Shared GPU memory:', '7.8 GB']],
      }[id];
      return F.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('');
    }
    const last = a => a.length ? a[a.length - 1] : 0;
    function fmtUp(ms) { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, x = s % 60; return `${d}:${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; }
    const kbps = v => v >= 1000 ? n1(v / 1000) + ' Mbps' : n1(v) + ' Kbps';
    const netMax = () => { const m = Math.max(100, ...H.net); for (const s of [100, 500, 1000, 5000, 10000, 50000, 100000]) if (m <= s) return s; return 1000000; };
    function tileSub(pc, id) {
      const ramGB = (pc.ram || 16) * 0.98;
      if (id === 'cpu') return `${last(H.cpu)}%  ${last(H.spd).toFixed(2)} GHz`;
      if (id === 'mem') return `${(ramGB * last(H.mem) / 100).toFixed(1)}/${ramGB.toFixed(1)} GB (${last(H.mem)}%)`;
      if (id === 'disk') return `SSD (NVMe)\n${Math.round(last(H.disk))}%`;
      if (id === 'net') { const r = last(H.net); return `Ethernet\nS: ${n1(r * 0.3)}  R: ${kbps(r * 0.7)}`; }
      return `${GPU_NAME}\n${last(H.gpu)}%`;
    }
    function stats(pc, id) {
      const st = (l, v, big) => `<div class="tm-stat${big ? ' big' : ''}"><span>${l}</span><b>${v}</b></div>`;
      const ps = viewProcs(pc);
      const threads = ps.reduce((s, p) => s + 4 + (hash(p.exe + p.pid) % 40), 0) + 1180, handles = ps.reduce((s, p) => s + 120 + (hash(p.pid + p.exe) % 1400), 0) + 21000;
      const ramGB = (pc.ram || 16) * 0.98, used = ramGB * last(H.mem) / 100;
      if (id === 'cpu') return `<div class="tm-srow">${st('Utilization', last(H.cpu) + '%')}${st('Speed', last(H.spd).toFixed(2) + ' GHz')}</div><div class="tm-srow">${st('Processes', ps.length)}${st('Threads', n0(threads))}${st('Handles', n0(handles))}</div><div class="tm-srow">${st('Up time', fmtUp(Date.now() - boot.t))}</div>`;
      if (id === 'mem') return `<div class="tm-srow">${st('In use (Compressed)', `${used.toFixed(1)} GB (${Math.round(80 + used * 9)} MB)`)}${st('Available', (ramGB - used).toFixed(1) + ' GB')}</div><div class="tm-srow">${st('Committed', `${(used + 2.1).toFixed(1)}/${(ramGB + 2.4).toFixed(1)} GB`)}${st('Cached', (ramGB - used - 1.3).toFixed(1) + ' GB')}</div><div class="tm-srow">${st('Paged pool', '412 MB')}${st('Non-paged pool', '318 MB')}</div>`;
      if (id === 'disk') { const a = last(H.disk); return `<div class="tm-srow">${st('Active time', Math.round(a) + '%')}${st('Average response time', (0.2 + a / 40).toFixed(1) + ' ms')}</div><div class="tm-srow">${st('Read speed', n1(a * 38) + ' KB/s')}${st('Write speed', n1(a * 61 + 12) + ' KB/s')}</div>`; }
      if (id === 'net') { const r = last(H.net); return `<div class="tm-srow">${st('Send', kbps(r * 0.3))}${st('Receive', kbps(r * 0.7))}</div>`; }
      return `<div class="tm-srow">${st('Utilization', last(H.gpu) + '%')}${st('Shared GPU memory', '0.4/7.8 GB')}</div><div class="tm-srow">${st('GPU Memory', '0.4/7.8 GB')}</div>`;
    }
    function drawGraph(cv, data, max, t, gridOn) {
      const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      const step = w / 60;
      if (gridOn) {
        g.strokeStyle = t.grid; g.lineWidth = 1; g.beginPath();
        for (let i = 1; i < 10; i++) { const y = Math.round(h * i / 10) + 0.5; g.moveTo(0, y); g.lineTo(w, y); }
        const off = (samples % 3) * step;
        for (let x = w - off; x > 0; x -= step * 3) { const xx = Math.round(x) + 0.5; g.moveTo(xx, 0); g.lineTo(xx, h); }
        g.stroke();
      }
      if (!data.length) return;
      const pts = data.slice(-61).map((v, i, a) => [w - (a.length - 1 - i) * step, h - clamp(v / max, 0, 1) * (h - 1)]);
      g.beginPath(); g.moveTo(pts[0][0], h); pts.forEach(p => g.lineTo(p[0], p[1])); g.lineTo(w, h); g.closePath(); g.fillStyle = t.fill; g.fill();
      g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.strokeStyle = t.color; g.lineWidth = 1; g.stroke();
    }
    function drawPerf() {
      const pc = getPc(); if (!pc || S.page !== 'performance') return;
      const maxOf = id => id === 'net' ? netMax() : 100;
      pageEl.querySelectorAll('.tm-tile').forEach(b => {
        const t = TILES.find(x => x.id === b.dataset.tile);
        drawGraph(b.querySelector('canvas'), H[t.id], maxOf(t.id), t, false);
        b.querySelector('small').textContent = tileSub(pc, t.id);
      });
      const t = TILES.find(x => x.id === S.perf), big = pageEl.querySelector('.tm-big');
      if (big) drawGraph(big, H[t.id], maxOf(t.id), t, true);
      const gm = pageEl.querySelector('[data-gmax]'); if (gm) gm.textContent = t.id === 'mem' ? ((pc.ram || 16) * 0.98).toFixed(1) + ' GB' : t.id === 'net' ? kbps(netMax()) : '100%';
      const sl = pageEl.querySelector('.tm-sl'); if (sl) sl.innerHTML = stats(pc, t.id);
    }

    // ----- Settings (Task Manager's own) -----
    function pgSettings() {
      const sel = (id, opts, cur) => `<select class="tm-sel" data-opt="${id}">${opts.map(([v, l]) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      const ck = (id, l) => `<label class="tm-ck"><input type="checkbox" data-opt="${id}"${S.opts[id] ? ' checked' : ''}><span>${esc(l)}</span></label>`;
      pageEl.innerHTML = `<div class="tm-ph"><h1>Settings</h1></div><div class="tm-set">
        <h2>App theme</h2>${sel('theme', [['sys', 'Use system setting'], ['light', 'Light']], 'light')}
        <h2>Default start page</h2>${sel('startPage', NAV, S.startPage)}
        <h2>Real time update speed</h2>${sel('speed', [[500, 'High'], [1000, 'Normal'], [4000, 'Low'], [0, 'Paused']], S.speed)}
        <h2>Efficiency mode</h2>${ck('askEff', 'Show Efficiency mode confirmation dialog')}
        <h2>Window management</h2>${ck('top', 'Always on top')}${ck('minUse', 'Minimize on use')}${ck('hideMin', 'Hide when minimized')}
        <h2>Other options</h2>${ck('fullName', 'Show full account name')}${ck('histAll', 'Show history for all processes')}
        <div class="tm-about"><h2>About</h2><p>Task Manager 10.0.26100.2605</p><p>&copy; Microsoft Corporation. All rights reserved.</p></div></div>`;
    }
    pageEl.addEventListener('change', e => {
      const o = e.target.closest('[data-opt]'); if (!o) return;
      const k = o.dataset.opt;
      if (k === 'speed') { S.speed = +o.value; startTimer(); }
      else if (k === 'startPage') S.startPage = o.value;
      else if (k === 'theme') { /* light only on this PC */ }
      else S.opts[k] = o.checked;
    });

    // ---------------- page events ----------------
    function rowsVisible() { return [...pageEl.querySelectorAll('.tm-grid tbody tr[data-k]')]; }
    function select(k, focusGrid) {
      S.sel = k;
      pageEl.querySelectorAll('.tm-grid tbody tr[data-k]').forEach(r => { const on = r.dataset.k === k; r.classList.toggle('sel', on); r.setAttribute('aria-selected', on); });
      const sp = pageEl.querySelector('[data-cmd="sprops"]'); if (sp) sp.disabled = !selStartup();
      syncCmds();
      if (focusGrid) { const g = pageEl.querySelector('.tm-grid'); if (g && document.activeElement !== g) g.focus({ preventScroll: true }); }
    }
    function moveSel(d, abs) {
      const rows = rowsVisible(); if (!rows.length) return;
      let i = rows.findIndex(r => r.dataset.k === S.sel);
      i = abs === 'home' ? 0 : abs === 'end' ? rows.length - 1 : clamp(i < 0 ? 0 : i + d, 0, rows.length - 1);
      select(rows[i].dataset.k);
      rows[i].scrollIntoView({ block: 'nearest' });
    }
    function toggleExp(id, on) {
      const k = S.page === 'users' ? 'u' : id;
      const now = S.exp.has(k), want = on === undefined ? !now : on;
      if (want === now) return false;
      if (want) S.exp.add(k); else S.exp.delete(k);
      if (!want && /^(w|up):/.test(S.sel || '')) S.sel = S.page === 'users' ? 'u:' + getPc().user : 'p:' + id;
      fillCurrent();
      return true;
    }
    pageEl.addEventListener('click', e => {
      const th = e.target.closest('.tm-grid th[data-col]');
      if (th) { const c = th.dataset.col, so = S.sort[S.page]; const num = ['cpu', 'mem', 'disk', 'net', 'impact'].includes(c); S.sort[S.page] = so && so.col === c ? { col: c, dir: -so.dir } : { col: c, dir: num ? -1 : 1 }; S.order = ''; fillCurrent(); return; }
      const tw = e.target.closest('[data-tw]');
      if (tw) { const id = tw.dataset.tw; toggleExp(id === 'u' ? 'u' : +id); return; }
      const tr = e.target.closest('.tm-grid tbody tr[data-k]');
      if (tr) { select(tr.dataset.k, true); return; }
      const tile = e.target.closest('[data-tile]');
      if (tile) { S.perf = tile.dataset.tile; pageEl.querySelectorAll('.tm-tile').forEach(b => { b.classList.toggle('on', b === tile); b.setAttribute('aria-selected', b === tile); }); perfDetail(getPc()); return; }
      const cb = e.target.closest('[data-cmd]');
      if (cb && !cb.disabled) command(cb.dataset.cmd, cb);
    });
    pageEl.addEventListener('dblclick', e => {
      const tr = e.target.closest('.tm-grid tbody tr[data-k]'); if (!tr || e.target.closest('[data-tw]')) return;
      const k = tr.dataset.k;
      if (/^p:/.test(k)) { const p = selProc(); if (p && kids(p).length) toggleExp(p.pid); }
      else if (/^u:/.test(k)) toggleExp('u');
      else if (/^s:/.test(k)) { const s = selStartup(); if (s) props(startupFile(s, getPc())); }
      else if (/^d:/.test(k)) { const p = selProc(); if (p && p.path) props(procFile(p)); }
    });
    pageEl.addEventListener('contextmenu', e => {
      const tr = e.target.closest('.tm-grid tbody tr[data-k]');
      e.preventDefault();
      if (!tr) return;
      select(tr.dataset.k, true);
      rowMenu(tr, e.clientX, e.clientY);
    });
    pageEl.addEventListener('keydown', e => {
      const g = e.target.closest('.tm-grid'); if (!g) return;
      const k = e.key, p = selProc();
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); moveSel(k === 'ArrowDown' ? 1 : -1); }
      else if (k === 'Home' || k === 'End') { e.preventDefault(); moveSel(0, k.toLowerCase()); }
      else if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); moveSel(k === 'PageDown' ? 10 : -10); }
      else if (k === 'ArrowRight') { e.preventDefault(); if (/^p:/.test(S.sel || '') && p && kids(p).length) toggleExp(p.pid, true); else if (/^u:/.test(S.sel || '')) toggleExp('u', true); }
      else if (k === 'ArrowLeft') {
        e.preventDefault();
        if (/^w:/.test(S.sel || '') && p) { S.sel = 'p:' + p.pid; fillCurrent(); }
        else if (/^up:/.test(S.sel || '')) { S.sel = 'u:' + getPc().user; fillCurrent(); }
        else if (/^p:/.test(S.sel || '') && p) toggleExp(p.pid, false);
        else if (/^u:/.test(S.sel || '')) toggleExp('u', false);
      }
      else if (k === 'Enter') { e.preventDefault(); if (/^p:/.test(S.sel || '') && p && kids(p).length) toggleExp(p.pid); else if (/^u:/.test(S.sel || '')) toggleExp('u'); else if (/^s:/.test(S.sel || '')) { const s = selStartup(); if (s) props(startupFile(s, getPc())); } }
      else if (k === 'Delete') { e.preventDefault(); if (['processes', 'details', 'users'].includes(S.page) && p && (S.page !== 'users' || /^up:/.test(S.sel))) endTask(S.page === 'details'); }
      else if (k === 'ContextMenu' || (k === 'F10' && e.shiftKey)) {
        e.preventDefault();
        const tr = pageEl.querySelector('.tm-grid tbody tr.sel'); if (!tr) return;
        const r = tr.getBoundingClientRect(); rowMenu(tr, r.left + 40, r.bottom);
      }
    });
    tmEl.addEventListener('keydown', e => {
      if (e.key === 'F5') { e.preventDefault(); refreshNow(); }
      else if ((e.ctrlKey || e.metaKey) && lc(e.key) === 'f') { e.preventDefault(); sIn.focus(); sIn.select(); }
      else if (e.key === 'Escape' && MENU) { e.preventDefault(); closeMenu(); }
    });
    function refreshNow() { const pc = getPc(); if (pc) { wiggle(pc); } renderPage(); looked(); }

    function command(id, b) {
      const p = selProc(), s = selStartup();
      if (id === 'run') return runDlg();
      if (id === 'end') return endTask(S.page === 'details');
      if (id === 'eff' && p) return toggleEff(p);
      if (id === 'view') { const r = b.getBoundingClientRect(); return menuAt(viewItems(), r.left, r.bottom + 2); }
      if (id === 'enable' && s) return setStartup(s, true);
      if (id === 'disable' && s) return setStartup(s, false);
      if (id === 'sprops' && s) return props(startupFile(s, getPc()));
      if (/^sv/.test(id)) return svCmd(id.slice(2));
      if (id === 'delhist') return note('(Usage history was cleared)');
    }
    function viewItems() {
      const sp = v => ({ label: { 500: 'High', 1000: 'Normal', 4000: 'Low', 0: 'Paused' }[v], check: S.speed === v, run: () => { S.speed = v; startTimer(); } });
      return [{ label: 'Refresh now', run: refreshNow }, { label: 'Update speed', sub: [sp(500), sp(1000), sp(4000), sp(0)] }, SEP,
        { label: 'Group by type', check: S.group, run: () => { S.group = !S.group; fillProcesses(); } },
        { label: 'Expand all', run: () => { viewProcs(getPc()).forEach(p => { if (kids(p).length) S.exp.add(p.pid); }); fillProcesses(); } },
        { label: 'Collapse all', run: () => { S.exp.clear(); if (/^w:/.test(S.sel || '')) S.sel = 'p:' + /^w:(\d+)/.exec(S.sel)[1]; fillProcesses(); } }, SEP,
        { label: 'Status values', sub: [{ label: 'Show suspended status', check: S.suspended, run: () => { S.suspended = true; fillProcesses(); } }, { label: 'Hide suspended status', check: !S.suspended, run: () => { S.suspended = false; fillProcesses(); } }] }];
    }
    function resItems() {
      const one = (k, label) => ({ label, sub: [{ label: 'Values', check: S.res[k] === 'v', run: () => { S.res[k] = 'v'; fillCurrent(); } }, { label: 'Percents', check: S.res[k] === 'p', run: () => { S.res[k] = 'p'; fillCurrent(); } }] });
      return [one('mem', 'Memory'), one('disk', 'Disk'), one('net', 'Network')];
    }
    function rowMenu(tr, x, y) {
      const k = tr.dataset.k, p = selProc();
      let items = null;
      if (/^(p|w|up):/.test(k) && p) {
        const ks = kids(p), open = S.exp.has(p.pid);
        items = [{ label: open ? 'Collapse' : 'Expand', dis: !ks.length || S.page === 'users', run: () => toggleExp(p.pid) },
          { label: 'Switch to', dis: p.group !== 'app' || p.synthetic, run: () => note(`(${p.name} is already on ${ctx.machine}'s screen)`) },
          { label: 'End task', run: () => endTask(false) },
          { label: 'Efficiency mode', check: S.eff.has(p.pid), dis: p.group === 'win' || p.synthetic, run: () => toggleEff(p) },
          { label: 'Resource values', sub: resItems() }, SEP,
          { label: 'Provide feedback', run: () => note('(Feedback Hub isn\'t available on this practice PC)') }, SEP,
          { label: 'Create memory dump file', run: () => dumpDlg(p) }, SEP,
          { label: 'Go to details', run: () => go('details', { sel: 'd:' + p.pid }) },
          { label: 'Open file location', dis: !p.path, run: () => openLoc(p.path) },
          { label: 'Search online', run: () => note('(Search is offline on this practice PC)') },
          { label: 'Properties', dis: !p.path, run: () => props(procFile(p)) }];
      } else if (/^d:/.test(k) && p) {
        const prio = S.prio.get(p.pid) || 'Normal';
        items = [{ label: 'End task', run: () => endTask(true) }, { label: 'End process tree', run: () => endTreeDlg(p) }, SEP,
          { label: 'Provide feedback', run: () => note('(Feedback Hub isn\'t available on this practice PC)') }, SEP,
          { label: 'Efficiency mode', check: S.eff.has(p.pid), dis: p.group === 'win' || p.synthetic, run: () => toggleEff(p) },
          { label: 'Set priority', sub: ['Realtime', 'High', 'Above normal', 'Normal', 'Below normal', 'Low'].map(l => ({ label: l, check: prio === l, run: () => S.prio.set(p.pid, l) })) },
          { label: 'Set affinity', dis: true }, SEP, { label: 'Analyze wait chain', dis: true }, { label: 'UAC virtualization', dis: true }, { label: 'Create memory dump file', run: () => dumpDlg(p) }, SEP,
          { label: 'Open file location', dis: !p.path, run: () => openLoc(p.path) }, { label: 'Search online', run: () => note('(Search is offline on this practice PC)') },
          { label: 'Properties', dis: !p.path, run: () => props(procFile(p)) }, { label: 'Go to service(s)', dis: lc(p.exe) !== 'svchost.exe', run: () => go('services') }];
      } else if (/^u:/.test(k)) {
        items = [{ label: S.exp.has('u') ? 'Collapse' : 'Expand', run: () => toggleExp('u') }, { label: 'Connect', dis: true }, { label: 'Disconnect', dis: true }, { label: 'Send message...', dis: true }, SEP,
          { label: 'Manage user accounts', run: () => note('(Open Settings > Accounts to manage accounts)') }];
      } else if (/^s:/.test(k)) {
        const s = selStartup(); if (!s) return;
        items = [{ label: s.enabled ? 'Disable' : 'Enable', run: () => setStartup(s, !s.enabled) }, { label: 'Open file location', run: () => openLoc(cmdPath(s.cmd)) },
          { label: 'Search online', run: () => note('(Search is offline on this practice PC)') }, { label: 'Properties', run: () => props(startupFile(s, getPc())) }];
      } else if (/^sv:/.test(k)) {
        const sv = selService(); if (!sv) return;
        const ns = !!(sv.live && sv.live.noStop);
        items = [{ label: 'Start', dis: sv.st === 'Running', run: () => svCmd('start') }, { label: 'Stop', dis: sv.st !== 'Running' || ns, run: () => svCmd('stop') }, { label: 'Restart', dis: sv.st !== 'Running' || ns, run: () => svCmd('restart') }, SEP,
          { label: 'Open Services', run: () => svCmd('open') }, { label: 'Search online', run: () => note('(Search is offline on this practice PC)') },
          { label: 'Go to details', dis: !sv.pid, run: () => go('details') }];
      } else return;
      S.ctxKey = k; tr.classList.add('ctx');
      menuAt(items, x, y);
    }

    // ---------------- actions ----------------
    function svCmd(k) {
      const sv = selService();
      const allowed = !window.PERKS || window.PERKS('services');
      if (k === 'open') { if (window.APPS_EXTRA.services) ctx.open('services', sv ? sv.name : ''); return; }
      if (!sv || !sv.live) return;
      if (!allowed) return note('(Starting and stopping services is unlocked by CompTIA A+ from Byte Mart)');
      const fn = { start: SEC.svcStart, stop: SEC.svcStop, restart: SEC.svcRestart }[k]; if (!fn) return;
      const r = fn(W(), ctx.machine, sv.name, 'gui');
      if (r && r.err) note(`(Couldn't ${k} ${sv.desc}: Error ${r.code}: ${r.msg})`); else ctx.changed();
      fillServices();
    }
    function endTask(fromDetails) {
      const p = selProc(); if (!p) return;
      if (p.synthetic) { ctx.close(); return; }
      if (p.crit) return critDlg(p);
      if (fromDetails) return confirmDlg(`Do you want to end ${p.exe}?`, 'If an open program is associated with this process, it will close and you will lose any unsaved data. If you end a system process, it might result in system instability. Are you sure you want to continue?', 'End process', () => doEnd(p));
      doEnd(p);
    }
    function endTreeDlg(p) {
      if (p.synthetic) { ctx.close(); return; }
      if (p.crit) return critDlg(p);
      confirmDlg(`Do you want to end the process tree of ${p.exe}?`, 'If open programs or processes are associated with this process tree, they will close and you will lose any unsaved data. If you end a system process, it might result in system instability. Are you sure you want to continue?', 'End process tree', () => doEnd(p));
    }
    function doEnd(p) {
      const r = SEC.endTask(W(), ctx.machine, p.pid, 'gui');
      ctx.changed();
      if (r && r.crashed) { bsod(); return; }
      S.eff.delete(p.pid); S.exp.delete(p.pid);
      if (selProc() === null) S.sel = null;
      const pc = getPc(); if (pc) wiggle(pc);
      fillCurrent();
    }
    function toggleEff(p) {
      if (p.group === 'win' || p.synthetic) return;
      if (S.eff.has(p.pid)) { S.eff.delete(p.pid); fillCurrent(); return; }
      const on = () => { S.eff.add(p.pid); fillCurrent(); };
      if (!S.opts.askEff) return on();
      confirmDlg('Turn on Efficiency mode?', 'Efficiency mode will lower process priority and improve power efficiency. This may cause instability for some processes.', 'Turn on Efficiency mode', on);
    }
    // the classic Task Manager confirmation (a task dialog)
    function confirmDlg(instr, text, okLabel, yes) {
      return dlg({ title: 'Task Manager', cls: 'xmsg tm-tdlg', width: 430,
        body: `<div class="tm-tdm"><p class="tm-tdh">${esc(instr)}</p><p>${esc(text)}</p></div>`,
        buttons: [['yes', okLabel], ['cancel', 'Cancel', { def: true }]], onButton: k => { if (k === 'yes') { yes(); return true; } } });
    }
    function critDlg(p) {
      return dlg({ title: 'Task Manager', cls: 'xmsg tm-tdlg', width: 450,
        body: `<div class="tm-tdm"><p class="tm-tdh">Do you want to end the system process '${esc(p.name)}'?</p><p>Ending this process will cause Windows to become unusable or shut down, causing you to lose unsaved data. Are you sure you want to continue?</p></div>`,
        foot: '<label class="xc tm-tdck"><input type="checkbox"><span>Abandon unsaved data and shut down.</span></label>',
        buttons: [['shut', 'Shut down', { dis: true }], ['cancel', 'Cancel', { def: true }]],
        onOpen: d => { const c = d.q('.tm-tdck input'); c.addEventListener('change', () => { d.q('[data-b=shut]').disabled = !c.checked; }); },
        onButton: (k, d) => { if (k === 'shut') { if (!d.q('.tm-tdck input').checked) return false; d.close(); doEnd(p); return true; } } });
    }
    function dumpDlg(p) {
      const pc = getPc();
      const file = `C:\\Users\\${pc.user}\\AppData\\Local\\Temp\\${p.exe.replace(/\.exe$/i, '')}.DMP`;
      const d = dlg({ title: 'Dumping process', cls: 'xmsg tm-tdlg', width: 420, buttons: [],
        body: `<div class="tm-tdm"><p class="tm-tdh">Dumping process</p><div class="tm-prog"><i></i></div></div>` });
      setTimeout(() => {
        if (d.closed) return;
        d.close();
        dlg({ title: 'Dump process', cls: 'xmsg tm-tdlg', width: 440, buttons: [['loc', 'Open file location'], ['ok', 'OK', { def: true }]],
          body: `<div class="tm-tdm"><p>The file has been successfully created:</p><p class="tm-path">${esc(file)}</p></div>`, onButton: k => { if (k === 'loc') { openLoc(file, { size: 92 * 1048576 + 4096, type: 'DMP File' }); return true; } } });
      }, 900);
    }
    function runDlg() {
      dlg({ title: 'Create new task', cls: 'tm-run', width: 400,
        body: `<div class="tm-runm"><i class="tm-runi">${S16('<rect x="1.5" y="2.5" width="13" height="11" rx="1.2" fill="#fff" stroke="#6b7a8c"/><path d="M1.5 5.5h13" stroke="#6b7a8c"/><path d="M4.5 10.5l2-2-2-2M8 10.5h3" stroke="#0f6cbd" stroke-width="1.2" fill="none"/>')}</i><p>Type the name of a program, folder, document, or Internet resource, and Windows will open it for you.</p></div>
          <div class="xrow"><span class="xl">Open:</span><input class="xt" id="tm-run-in" list="tm-run-dl" autocomplete="off" spellcheck="false" autofocus></div>
          <datalist id="tm-run-dl"><option value="ms-settings:appsfeatures"><option value="appwiz.cpl"><option value="taskmgr"></datalist>
          <label class="xc tm-runck"><input type="checkbox"><span>Create this task with administrative privileges.</span></label>`,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['browse', 'Browse...', { dis: true }]],
        onButton: (k, d) => {
          if (k !== 'ok') return;
          const v = d.q('#tm-run-in').value.trim(); if (!v) return false;
          const m = RUNMAP[lc(v)];
          if (m && window.APPS_EXTRA[m[0]]) { setTimeout(() => ctx.open(m[0], m[1]), 0); return; }
          dlg({ title: v, cls: 'xmsg tm-tdlg', width: 420, owner: d, buttons: [['ok', 'OK', { def: true }]],
            body: `<div class="tm-tdm tm-err"><i>${S16('<circle cx="8" cy="8" r="7" fill="#c42b1c"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" stroke-width="1.4"/>')}</i><p>Windows cannot find '${esc(v)}'. Make sure you typed the name correctly, and then try again.</p></div>` });
          return false;
        } });
    }

    // ---------------- file Properties (the real Win32 sheet) ----------------
    const longDate = t => { const d = new Date(t); return `${d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}, ${d.toLocaleTimeString('en-US')}`; };
    function fileFacts(f) {
      const h = hash(f.path), now = Date.now();
      const size = f.size || (f.bad ? 4849664 : 61440 + (h % 9000) * 1024 + (h % 7) * 512);
      const day = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
      const created = f.bad ? day(now - 2 * DAY) + 3 * HOUR + 12 * 60000 + 44000 : day(now - (40 + h % 200) * DAY) + ((h >> 3) % 20 + 2) * HOUR + (h % 3600) * 1000;
      const modified = f.bad ? created : created + ((h >> 5) % 30) * DAY;
      return { size, created, modified, accessed: f.bad ? now - 7 * 60000 : day(now) + 8 * HOUR + (h % 7200) * 1000, signed: now - (60 + h % 120) * DAY };
    }
    const fmtSize = b => { const u = b >= 1073741824 ? [1073741824, 'GB'] : b >= 1048576 ? [1048576, 'MB'] : [1024, 'KB']; const v = b / u[0]; return `${v >= 100 ? Math.round(v) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u[1]}`; };
    function props(f) {
      if (!f || !f.path) return;
      const pc = getPc(), i = f.path.lastIndexOf('\\'), folder = f.path.slice(0, i), file = f.path.slice(i + 1), x = fileFacts(f);
      const signer = !f.publisher ? '' : f.publisher === 'Microsoft Corporation' && /^C:\\Windows\\/i.test(f.path) ? 'Microsoft Windows' : f.publisher;
      const ms = f.publisher === 'Microsoft Corporation';
      // two rows of tabs, like the real sheet; an unsigned file simply has no Digital Signatures tab
      const rows = [['Security', 'Details', 'Previous Versions'], ['General', 'Compatibility'].concat(signer ? ['Digital Signatures'] : [])];
      const tabs = rows[1].concat(rows[0]);
      const tabsHTML = () => rows.map((r, j) => `<div class="xtr" data-r="${j}">${r.map(t => `<button class="xtab" data-tab="${t}" role="tab">${t}</button>`).join('')}</div>`).join('');
      const kv = rows => `<div class="tm-kv">${rows.map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('')}</div>`;
      const ck = (l, on, dis) => `<label class="xc"><input type="checkbox"${on ? ' checked' : ''}${dis ? ' disabled' : ''}><span>${l}</span></label>`;
      const sz = b => `${fmtSize(b)} (${n0(b)} bytes)`;
      const users = /\\Users\\/i.test(f.path) ? [['SYSTEM', ''], [`${userOf(pc)} (${pc.user}@mochi.local)`, ''], [`Administrators (${pc.name}\\Administrators)`, '']] : [['SYSTEM', ''], [`Administrators (${pc.name}\\Administrators)`, ''], [`Users (${pc.name}\\Users)`, ''], ['TrustedInstaller', '']];
      const ver = f.ver ? `${10 + h2(f.path) % 21}.${h2(f.path + 'a') % 9}.${26100 + h2(f.path) % 400}.${h2(f.path + 'b') % 3000}` : '';
      const body = `<div class="xtabs" data-rows="2">${tabsHTML()}</div>
        <div class="xpanel">
          <div class="xpg" data-pg="General">
            <div class="tm-pgh"><i class="tm-pgi">${picon(file)}</i><input class="xt" value="${esc(file)}" readonly></div><div class="xhr"></div>
            ${kv([['Type of file:', 'Application (.exe)'], ['Description:', esc(f.desc || file)]])}<div class="xhr"></div>
            ${kv([['Location:', esc(folder)], ['Size:', sz(x.size)], ['Size on disk:', sz(Math.ceil(x.size / 4096) * 4096)]])}<div class="xhr"></div>
            ${kv([['Created:', longDate(x.created)], ['Modified:', longDate(x.modified)], ['Accessed:', longDate(x.accessed)]])}<div class="xhr"></div>
            <div class="tm-kv"><span>Attributes:</span><span class="tm-attrs">${ck('Read-only')}${ck('Hidden')}<button class="xb" disabled>Advanced...</button></span></div>
          </div>
          <div class="xpg" data-pg="Compatibility" hidden>
            <p>If this program isn't working correctly on this version of Windows, try running the compatibility troubleshooter.</p>
            <p><button class="xb" disabled>Run compatibility troubleshooter</button></p>
            <p><a class="tm-lnk">How do I choose compatibility settings manually?</a></p>
            <fieldset class="xfs"><legend>Compatibility mode</legend>${ck('Run this program in compatibility mode for:', false, ms)}<select class="xs" disabled><option>Windows 8</option></select></fieldset>
            <fieldset class="xfs"><legend>Settings</legend>${ck('Reduced color mode', false, true)}${ck('Run in 640 x 480 screen resolution', false, ms)}${ck('Disable fullscreen optimizations', false, ms)}${ck('Run this program as an administrator', false, ms)}${ck('Register this program for restart', false, ms)}${ck('Use legacy display ICC color management', false, ms)}
            <p><button class="xb" disabled>Change high DPI settings</button></p></fieldset>
            <p><button class="xb" disabled>Change settings for all users</button></p>
          </div>
          ${signer ? `<div class="xpg" data-pg="Digital Signatures" hidden>
            <p>Signature list</p>
            <div class="xlist tm-sigl"><table><thead><tr><th>Name of signer:</th><th>Digest algorithm</th><th>Timestamp</th></tr></thead>
              <tbody><tr class="sel"><td>${esc(signer)}</td><td>sha256</td><td>${esc(longDate(x.signed).replace(/, (\d+:\d+)/, ' $1'))}</td></tr></tbody></table></div>
            <div class="tm-right"><button class="xb" data-b="sigdet">Details</button></div>
          </div>` : ''}
          <div class="xpg" data-pg="Security" hidden>
            ${kv([['Object name:', esc(f.path)]])}
            <p class="tm-mt">Group or user names:</p>
            <div class="xlist tm-secl">${users.map((u, j) => `<div class="tm-secu${j ? '' : ' sel'}"><i>${PI.user}</i>${esc(u[0])}</div>`).join('')}</div>
            <div class="tm-right tm-sp">To change permissions, click Edit. <button class="xb" disabled>Edit...</button></div>
            <div class="xlist tm-perm"><table><thead><tr><th>Permissions for SYSTEM</th><th>Allow</th><th>Deny</th></tr></thead><tbody>
              ${['Full control', 'Modify', 'Read & execute', 'Read', 'Write', 'Special permissions'].map((pm, j) => `<tr><td>${pm}</td><td>${j < 5 ? '&#10003;' : ''}</td><td></td></tr>`).join('')}</tbody></table></div>
            <div class="tm-right tm-sp">For special permissions or advanced settings, click Advanced. <button class="xb" disabled>Advanced</button></div>
          </div>
          <div class="xpg" data-pg="Details" hidden>
            <div class="xlist tm-detl"><table><thead><tr><th>Property</th><th>Value</th></tr></thead><tbody>
              <tr class="tm-dg"><td colspan="2">Description</td></tr>
              ${[['File description', f.desc || ''], ['Type', 'Application'], ['File version', ver], ['Product name', f.ver ? (ms ? 'Microsoft&reg; Windows&reg; Operating System' : esc(f.desc || '')) : ''], ['Product version', ver], ['Copyright', f.ver && f.publisher ? `&copy; ${esc(f.publisher)}. All rights reserved.` : ''],
                ['Size', fmtSize(x.size)], ['Date modified', new Date(x.modified).toLocaleString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })], ['Language', f.ver ? 'English (United States)' : ''], ['Original filename', f.ver ? esc(file) : '']]
                .map(([a, b]) => `<tr><td>${a}</td><td>${a === 'File description' ? esc(b) : b}</td></tr>`).join('')}
            </tbody></table></div>
            <p><a class="tm-lnk">Remove Properties and Personal Information</a></p>
          </div>
          <div class="xpg" data-pg="Previous Versions" hidden>
            <p>Previous versions come from File History or from restore points.</p>
            <p>File versions:</p>
            <div class="xlist tm-pvl"><table><thead><tr><th>Name</th><th>Date modified</th></tr></thead><tbody></tbody></table><p class="empty">There are no previous versions available.</p></div>
            <div class="tm-right"><button class="xb" disabled>Open</button> <button class="xb" disabled>Restore</button></div>
          </div>
        </div>`;
      const d = dlg({ title: `${file} Properties`, cls: 'tm-props', width: 380, body, buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }]],
        onButton: k => { if (k === 'sigdet') { sigDetails(signer, x, d); return false; } } });
      const strip = d.q('.xtabs');
      const show = t => {
        const ri = rows.findIndex(r => r.includes(t));
        if (ri > -1 && ri !== rows.length - 1) { rows.push(rows.splice(ri, 1)[0]); strip.innerHTML = tabsHTML(); } // the clicked row moves down next to the page
        strip.querySelectorAll('.xtab').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        d.el.querySelectorAll('.xpg').forEach(pg => { pg.hidden = pg.dataset.pg !== t; }); d.tab = t;
      };
      strip.addEventListener('click', e => { const b = e.target.closest('.xtab'); if (b) { show(b.dataset.tab); strip.querySelector(`[data-tab="${b.dataset.tab}"]`).focus(); } });
      strip.addEventListener('keydown', e => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const j = (tabs.indexOf(d.tab) + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length; show(tabs[j]); strip.querySelector(`[data-tab="${tabs[j]}"]`).focus(); e.preventDefault(); });
      show('General');
      return d;
    }
    const h2 = s => hash(s) >>> 4;
    const userOf = pc => { const u = window.AD && AD.user ? AD.user(W(), pc.user) : null; return (u && (u.display || u.name)) || pc.user; };
    function sigDetails(signer, x, owner) {
      dlg({ title: 'Digital Signature Details', cls: 'tm-sigd', width: 400, owner, buttons: [['ok', 'OK', { def: true }]],
        body: `<div class="xtabs" data-rows="1"><div class="xtr"><button class="xtab on">General</button><button class="xtab">Advanced</button></div></div><div class="xpanel">
          <div class="tm-sigok"><i>${S16('<path d="M8 1.4l5.6 2v4.3c0 3.3-2.3 5.8-5.6 6.9-3.3-1.1-5.6-3.6-5.6-6.9V3.4z" fill="#2b7bd6"/><path d="M5.2 8.2l2 2 3.8-4" stroke="#fff" stroke-width="1.5" fill="none"/>')}</i><div><b>Digital Signature Information</b><p>This digital signature is OK.</p></div></div>
          <fieldset class="xfs"><legend>Signer information</legend><div class="tm-kv"><span>Name:</span><span>${esc(signer)}</span><span>E-mail:</span><span>Not available</span><span>Signing time:</span><span>${esc(longDate(x.signed))}</span></div>
          <div class="tm-right"><button class="xb" disabled>View Certificate</button></div></fieldset>
          <fieldset class="xfs"><legend>Countersignatures</legend><div class="xlist tm-csl"><table><thead><tr><th>Name of signer:</th><th>E-mail address:</th><th>Timestamp</th></tr></thead><tbody><tr><td>Microsoft Time-Stamp Service</td><td>Not available</td><td>${esc(new Date(x.signed).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</td></tr></tbody></table></div></fieldset></div>` });
    }

    // a small File Explorer window that opens at the file's folder ("Open file location")
    function openLoc(path, o) {
      o = o || {};
      const i = path.lastIndexOf('\\'), folder = path.slice(0, i), file = path.slice(i + 1), x = fileFacts({ path, bad: /\\AppData\\Roaming\\svch0st/i.test(path), size: o.size });
      const nm = folder.split('\\').pop() || folder;
      dlg({ title: nm, cls: 'tm-expw', width: 640, modal: false, buttons: [], icon: PI.folder,
        body: `<div class="tm-exb"><span class="tm-exn"><i>${I.back}</i><i class="dis">${I.fwd}</i><i>${I.up}</i><i>${I.refresh}</i></span><div class="tm-exa"><i>${PI.folder}</i><span>${esc(folder)}</span></div><div class="tm-exs">${I.search}<span>Search ${esc(nm)}</span></div></div>
          <div class="tm-exl"><table><thead><tr><th>Name</th><th>Date modified</th><th>Type</th><th>Size</th></tr></thead>
            <tbody><tr class="sel"><td><i>${/\.exe$/i.test(file) ? picon(file) : PI.exe}</i>${esc(file)}</td><td>${new Date(x.modified).toLocaleString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</td><td>${esc(o.type || 'Application')}</td><td>${n0(Math.ceil(x.size / 1024))} KB</td></tr></tbody></table></div>
          <div class="tm-exst">1 item &nbsp;&nbsp; 1 item selected &nbsp;${fmtSize(x.size)}</div>` });
    }

    // ---------------- the "your device ran into a problem" screen ----------------
    function qr() {
      let s = 9157, out = '';
      const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, n = 25;
      const inF = (x, y) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inF(x, y) && rnd() < 0.48) out += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
      const f = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#0078d7"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
      return `<svg viewBox="-1 -1 27 27" shape-rendering="crispEdges" aria-hidden="true"><rect x="-1" y="-1" width="27" height="27" fill="#0078d7"/><g fill="#fff">${f(0, 0)}${f(n - 7, 0)}${f(0, n - 7)}${out}</g></svg>`;
    }
    function bsod() {
      closeAll(); bsodOn = true;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      const host = ctx.layer.closest('.win11') || ctx.layer;
      const el = document.createElement('div'); el.className = 'tm-bsod'; el.setAttribute('role', 'alert');
      el.innerHTML = `<div class="tm-bsin"><p class="tm-bsf">:(</p><p class="tm-bst">Your device ran into a problem and needs to restart. We're just collecting some error info, and then we'll restart for you.</p><p class="tm-bsp"><span>0</span>% complete</p>
        <div class="tm-bsq"><i>${qr()}</i><div><p>For more information about this issue and possible fixes, visit https://www.windows.com/stopcode</p><p>If you call a support person, give them this info:<br>Stop code: CRITICAL_PROCESS_DIED</p></div></div></div>`;
      host.appendChild(el);
      let pct = 0;
      const cnt = el.querySelector('.tm-bsp span');
      const iv = setInterval(() => { pct = Math.min(100, pct + 10 + Math.floor(Math.random() * 16)); cnt.textContent = pct; if (pct >= 100) clearInterval(iv); }, 420);
      setTimeout(() => { clearInterval(iv); el.classList.add('tm-black'); el.innerHTML = ''; }, 4000);
      setTimeout(() => { // the PC has rebooted
        el.remove(); bsodOn = false;
        S.sel = null; S.ctxKey = null; S.exp.clear(); S.eff.clear(); vals.clear(); H = { cpu: [], mem: [], disk: [], net: [], gpu: [], spd: [] }; samples = 0;
        const pc = getPc(); if (pc) { ensureBoot(pc); wiggle(pc); }
        renderPage();
      }, 4700);
    }

    // ---------------- menus (WinUI flyouts) ----------------
    let MENU = null;
    function closeMenu() {
      if (!MENU) return;
      MENU.els.forEach(e => e.remove()); MENU = null;
      if (S.ctxKey) { S.ctxKey = null; root.querySelectorAll('tr.ctx').forEach(r => r.classList.remove('ctx')); }
    }
    function menuAt(items, x, y) { closeMenu(); MENU = { els: [] }; const p = panel(items, x, y, 0); const f = p.querySelector('.tm-mi:not([disabled])'); p.focus(); if (f) f.focus(); }
    function panel(items, x, y, lvl) {
      const el = document.createElement('div');
      el.className = 'tm-menu'; el.tabIndex = -1; el.setAttribute('role', 'menu');
      const ckCol = items.some(it => 'check' in it);
      el.innerHTML = items.map((it, i) => it.sep ? '<div class="tm-msep" role="separator"></div>' : `<button class="tm-mi" role="menuitem" data-i="${i}"${it.dis ? ' disabled' : ''}>${ckCol ? `<span class="tm-mck">${it.check ? I.check : ''}</span>` : ''}<span class="tm-ml">${esc(it.label)}</span>${it.sub ? `<span class="tm-ma">${I.chevR}</span>` : ''}</button>`).join('');
      el._items = items; el._lvl = lvl;
      ctx.layer.appendChild(el);
      const lr = ctx.layer.getBoundingClientRect();
      el.style.left = clamp(x - lr.left, 2, Math.max(2, lr.width - el.offsetWidth - 2)) + 'px';
      el.style.top = clamp(y - lr.top, 2, Math.max(2, lr.height - el.offsetHeight - 2)) + 'px';
      MENU.els.push(el);
      el.addEventListener('pointerover', e => {
        const b = e.target.closest('.tm-mi'); if (!b) return;
        const it = items[+b.dataset.i]; closeLevels(lvl + 1);
        if (it && it.sub && !b.disabled) openSub(el, b);
      });
      el.addEventListener('click', e => { const b = e.target.closest('.tm-mi'); if (b) pick(el, b); });
      el.addEventListener('keydown', e => {
        const bs = [...el.querySelectorAll('.tm-mi:not([disabled])')], i = bs.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]; if (n) n.focus(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); const b = document.activeElement.closest('.tm-mi'); if (b && items[+b.dataset.i].sub) pick(el, b); }
        else if (e.key === 'ArrowLeft' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (lvl > 0) { closeLevels(lvl); const pr = MENU && MENU.els[lvl - 1]; const f = pr && pr.querySelector('.tm-mi.open'); if (f) f.focus(); } else { closeMenu(); focusGrid(); } }
        else if (e.key === 'Tab') e.preventDefault();
      });
      return el;
    }
    function closeLevels(n) { while (MENU && MENU.els.length > n) MENU.els.pop().remove(); if (MENU) { const p = MENU.els[n - 1]; if (p) p.querySelectorAll('.tm-mi.open').forEach(b => b.classList.remove('open')); } }
    function openSub(el, b) {
      const it = el._items[+b.dataset.i]; closeLevels(el._lvl + 1);
      const r = b.getBoundingClientRect();
      b.classList.add('open');
      const p = panel(it.sub, r.right - 2, r.top - 5, el._lvl + 1);
      const lr = ctx.layer.getBoundingClientRect();
      if (r.right + p.offsetWidth > lr.right) p.style.left = Math.max(2, r.left - lr.left - p.offsetWidth + 2) + 'px';
      return p;
    }
    function pick(el, b) {
      const it = el._items[+b.dataset.i]; if (!it || b.disabled) return;
      if (it.sub) { const p = openSub(el, b); const f = p.querySelector('.tm-mi:not([disabled])'); if (f) f.focus(); return; }
      closeMenu(); focusGrid();
      if (it.run) it.run();
    }
    function focusGrid() { const g = pageEl.querySelector('.tm-grid'); if (g && !DL.length) g.focus({ preventScroll: true }); }
    const outside = e => { if (MENU && !MENU.els.some(m => m.contains(e.target)) && !(e.target.closest && e.target.closest('[data-cmd="view"]'))) closeMenu(); };
    document.addEventListener('pointerdown', outside, true);

    // ---------------- dialog boxes (Win32 look from aduc.css) ----------------
    const DL = [];
    function dlg(o) {
      closeMenu();
      const el = document.createElement('div');
      el.className = 'xd tm-xd ' + (o.cls || '');
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', o.title);
      const btns = o.buttons || [['ok', 'OK', { def: true }], ['cancel', 'Cancel']];
      el.innerHTML = `<div class="xd-t">${o.icon ? `<i class="tm-xdi">${o.icon}</i>` : ''}<span class="xd-tt">${esc(o.title)}</span><button class="xd-tb xd-x" data-b="${btns.some(b => b[0] === 'cancel') ? 'cancel' : 'x'}" aria-label="Close" title="Close">${XSVG}</button></div>
        <div class="xd-b">${o.body}</div>${btns.length || o.foot ? `<div class="xd-f">${o.foot || ''}${btns.map(([k, l, f]) => `<button class="xb${f && f.def ? ' def' : ''}" data-b="${k}"${f && f.dis ? ' disabled' : ''}>${esc(l)}</button>`).join('')}</div>` : ''}`;
      if (o.width) el.style.width = o.width + 'px';
      ctx.popup(el);
      const d = { el, o, owner: o.owner || null, q: s => el.querySelector(s), close: () => closeDlg(d) };
      DL.push(d);
      placeDlg(d);
      if (o.modal !== false) shield(true);
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-b]'); if (!b || b.disabled) return;
        e.preventDefault();
        const k = b.dataset.b;
        if (k === 'x') { closeDlg(d); return; }
        const r = o.onButton ? o.onButton(k, d) : undefined;
        if (r === false) return;
        if (k === 'ok' || k === 'cancel' || r === true) closeDlg(d);
      });
      el.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); const c = el.querySelector('.xd-f [data-b=cancel]'); if (c) c.click(); else closeDlg(d); }
        else if (e.key === 'Enter' && !['BUTTON', 'TEXTAREA', 'A'].includes(e.target.tagName)) { const def = el.querySelector('.xd-f .xb.def:not([disabled])'); if (def) { e.preventDefault(); def.click(); } }
      });
      const bar = el.querySelector('.xd-t');
      bar.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('.xd-tb')) return;
        e.preventDefault(); bar.setPointerCapture(e.pointerId);
        const pr = el.parentElement.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop;
        const mv = ev => { el.style.left = clamp(ox + ev.clientX - sx, -el.offsetWidth + 80, pr.width - 60) + 'px'; el.style.top = clamp(oy + ev.clientY - sy, 0, pr.height - 28) + 'px'; };
        const up = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
        bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
      });
      if (o.onOpen) o.onOpen(d);
      setTimeout(() => { if (d.closed) return; const f = el.querySelector('[autofocus]') || el.querySelector('.xd-f .xb.def:not([disabled])') || el.querySelector('.xd-f .xb:not([disabled])') || el; if (f.focus) f.focus(); }, 20);
      return d;
    }
    function placeDlg(d) {
      const par = d.el.parentElement; if (!par) return;
      const pr = par.getBoundingClientRect(), or = (d.owner ? d.owner.el : root).getBoundingClientRect();
      const ww = d.el.offsetWidth, hh = d.el.offsetHeight;
      const x = or.left - pr.left + (or.width - ww) / 2 + (d.o.modal === false ? 24 : 0), y = or.top - pr.top + Math.max(10, (or.height - hh) / 2.6) + (d.o.modal === false ? 20 : 0);
      d.el.style.left = Math.round(clamp(x, 4, Math.max(4, pr.width - ww - 4))) + 'px';
      d.el.style.top = Math.round(clamp(y, 4, Math.max(4, pr.height - hh - 4))) + 'px';
    }
    function shield(on) {
      let sh = tmEl.querySelector(':scope > .tm-shield');
      const need = on || DL.some(d => d.o.modal !== false);
      if (need && !sh) {
        sh = document.createElement('div'); sh.className = 'tm-shield';
        sh.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const top = DL.filter(d => d.o.modal !== false).pop(); if (top) { top.el.classList.remove('flash'); void top.el.offsetWidth; top.el.classList.add('flash'); const f = top.el.querySelector('.xd-f .xb.def:not([disabled])'); if (f) f.focus(); } });
        sh.addEventListener('contextmenu', e => e.preventDefault());
        tmEl.appendChild(sh);
      } else if (!need && sh) sh.remove();
    }
    function closeDlg(d) {
      if (d.closed) return; d.closed = true;
      DL.filter(x => x.owner === d).forEach(closeDlg);
      d.el.remove(); DL.splice(DL.indexOf(d), 1);
      shield(false);
      const next = d.owner && !d.owner.closed ? d.owner.el.querySelector('.xd-f .xb.def') : null;
      if (next) next.focus(); else if (!DL.some(x => x.o.modal !== false)) focusGrid();
    }
    function closeAll() { DL.slice().reverse().forEach(closeDlg); closeMenu(); }

    // ---------------- live updates ----------------
    function liveUpdate(pc) {
      if (S.page === 'performance') return drawPerf();
      if (S.page === 'processes' || S.page === 'users') {
        const so = S.sort[S.page];
        if (S.page === 'processes' && so && ['cpu', 'mem', 'disk', 'net'].includes(so.col) && procList(pc).map(p => p.pid).join(',') !== S.order) return fillProcesses();
        const t = pageEl.querySelector('.tm-grid table'); if (!t) return;
        const hc = (v, a, b) => v >= b ? 'tm-hot2' : v >= a ? 'tm-hot1' : '';
        for (const [c, a, b] of [['cpu', 75, 90], ['mem', 70, 85], ['disk', 70, 90], ['net', 70, 90]]) {
          const sp = t.querySelector(`[data-tot="${c}"]`); if (!sp) continue;
          sp.textContent = tot[c] + '%';
          const th = sp.closest('th'); th.classList.remove('tm-hot1', 'tm-hot2'); const k = hc(tot[c], a, b); if (k) th.classList.add(k);
        }
        const ps = viewProcs(pc), byPid = new Map(ps.map(p => [p.pid, p]));
        t.querySelectorAll('tbody tr[data-pid]').forEach(tr => {
          if (tr.classList.contains('tm-kid') && S.page === 'processes') return;
          const p = byPid.get(+tr.dataset.pid); if (!p) return;
          const v = V(p);
          tr.querySelectorAll('td[data-v]').forEach(td => { const c = td.dataset.v; td.textContent = fmt(c, v[c], pc); td.style.backgroundColor = heatOf(c, v[c], pc); });
        });
        const ur = t.querySelector('tbody tr[data-user]');
        if (ur) {
          const mine = ps.filter(p => lc(p.user) === lc(pc.user)), sum = c => r1(mine.reduce((s, p) => s + V(p)[c], 0));
          ur.querySelectorAll('td[data-v]').forEach(td => { const c = td.dataset.v, v = sum(c); td.textContent = fmt(c, v, pc); td.style.backgroundColor = heatOf(c, v, pc); });
        }
        return;
      }
      if (S.page === 'details') {
        const so = S.sort.details;
        if (so && (so.col === 'cpu' || so.col === 'mem')) {
          const list = sortBy(viewProcs(pc).filter(p => matchQ(p.exe, p.name, p.publisher, p.pid, p.desc, p.user)), so, dval, (a, b) => a.pid - b.pid);
          if (list.map(p => p.pid).join(',') !== S.order) return fillDetails();
        }
        const byPid = new Map(viewProcs(pc).map(p => [p.pid, p]));
        pageEl.querySelectorAll('.tm-td2 tbody tr[data-pid]').forEach(tr => {
          const p = byPid.get(+tr.dataset.pid); if (!p) return;
          const v = V(p);
          tr.querySelector('[data-dv="cpu"]').textContent = String(Math.round(v.cpu)).padStart(2, '0');
          tr.querySelector('[data-dv="mem"]').textContent = n0(v.mem * 1024) + ' K';
        });
      }
    }
    function tick() {
      const pc = getPc(); if (!pc || bsodOn) return;
      ensureBoot(pc);
      // the world can change behind our back (PowerShell, a reset): drop rows that are gone
      wiggle(pc); sample(pc);
      if (!root.isConnected || root.offsetParent === null) return;
      if (S.sel && /^(p|w|d|up):/.test(S.sel) && !selProc()) { S.sel = null; fillCurrent(); return; }
      liveUpdate(pc);
    }
    function startTimer() { clearInterval(timer); timer = S.speed ? setInterval(tick, S.speed) : null; }

    // ---------------- start ----------------
    startTimer();
    const pc0 = getPc(); if (pc0) { ensureBoot(pc0); wiggle(pc0); sample(pc0); }
    renderPage();

    return {
      render() { if (bsodOn) return; closeMenu(); const pc = getPc(); if (pc) wiggle(pc); if (S.sel && /^(p|w|d|up):/.test(S.sel) && !selProc()) S.sel = null; if (S.sel && /^s:/.test(S.sel) && !selStartup()) S.sel = null; renderPage(); },
      closeDialogs() { closeAll(); },
      onOpen(arg) {
        const map = { processes: 'processes', performance: 'performance', apphistory: 'apphistory', 'app history': 'apphistory', startup: 'startup', 'startup apps': 'startup', users: 'users', details: 'details', services: 'services', settings: 'settings' };
        const p = map[lc(arg)];
        if (p && p !== S.page) { go(p); return; }
        if (!p && S.first !== true && S.startPage !== S.page) { S.first = true; go(S.startPage); return; }
        S.first = true;
        renderPage(); looked();
      },
    };
  }

  window.APPS_EXTRA.taskmgr = {
    title: 'Task Manager',
    icon: APP_ICON,
    size: [0.66, 0.78],
    kind: 'System',
    keywords: ['task manager', 'taskmgr', 'taskmgr.exe', 'processes', 'end task'],
    desktop: false,
    hidden: false,
    mount,
  };
})();
