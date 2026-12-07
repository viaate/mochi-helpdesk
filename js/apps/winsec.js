// winsec.js: Windows Security (the Windows 11 app) on a coworker's PC.
// Reads and changes w.pcs[ctx.machine].defender only through SEC.* helpers (scan, threatAction, restoreThreat, setRtp, pcRead).
// onOpen(arg): 'home' | 'virus' | 'history' | 'settings' (Virus & threat protection settings) | 'firewall'.
//   Also accepted: 'scanoptions', 'allowed', 'updates', 'ransomware', 'account', 'appbrowser', 'device', 'health', 'family', 'prefs',
//   and windowsdefender: URIs ('windowsdefender://threat', '://threatsettings', '://network', '://history', ...).
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY = 86400000;
  const pad = n => String(n).padStart(2, '0');
  function fmtDT(t) {
    if (!t) return '';
    const d = new Date(t); let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h}:${pad(d.getMinutes())} ${ap}`;
  }
  const fmtD = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; };

  // ---------- icons (Fluent-style outlines, 24px grid) ----------
  const sv = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const gearPath = (() => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      for (const [da, r] of [[-0.36, 7.1], [-0.19, 9.4], [0.19, 9.4], [0.36, 7.1]]) pts.push((12 + r * Math.cos(a + da)).toFixed(2) + ' ' + (12 + r * Math.sin(a + da)).toFixed(2));
    }
    return 'M' + pts.join('L') + 'z';
  })();
  const SHIELD = 'M12 3c2.7 1.9 5.4 2.8 8 2.8v5.5c0 4.8-2.8 8.1-8 9.7-5.2-1.6-8-4.9-8-9.7V5.8c2.6 0 5.3-.9 8-2.8z';
  const I = {
    home: sv('<path d="M3.5 10.6L12 3.8l8.5 6.8v8.9a1 1 0 01-1 1h-4.8v-6.2H9.3v6.2H4.5a1 1 0 01-1-1z"/>'),
    shield: sv(`<path d="${SHIELD}"/>`),
    shieldX: sv(`<path d="${SHIELD}"/><path d="M9.6 9.6l4.8 4.8M14.4 9.6l-4.8 4.8"/>`),
    shieldOk: sv(`<path d="${SHIELD}"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>`),
    person: sv('<circle cx="12" cy="8" r="4.2"/><path d="M4.5 20.5c.5-4 3.4-6.2 7.5-6.2s7 2.2 7.5 6.2"/>'),
    wave: sv('<circle cx="12" cy="12" r="1.7"/><path d="M8.6 15.4a4.8 4.8 0 010-6.8M15.4 8.6a4.8 4.8 0 010 6.8M5.6 18.4a9 9 0 010-12.8M18.4 5.6a9 9 0 010 12.8"/>'),
    appwin: sv('<rect x="3" y="4.5" width="18" height="15" rx="1.8"/><path d="M3 8.5h18"/><path d="M12 10.8c1.3.9 2.6 1.3 3.8 1.3v2.1c0 2-1.4 3.3-3.8 4-2.4-.7-3.8-2-3.8-4v-2.1c1.2 0 2.5-.4 3.8-1.3z"/>'),
    laptop: sv('<rect x="5" y="5" width="14" height="10" rx="1.2"/><path d="M2.5 18.5h19"/>'),
    heart: sv('<path d="M12 19.8s-7.8-4.5-7.8-10.1a4.2 4.2 0 017.8-2.2 4.2 4.2 0 017.8 2.2c0 5.6-7.8 10.1-7.8 10.1z"/>'),
    family: sv('<circle cx="8.5" cy="7.5" r="2.9"/><circle cx="16.8" cy="9" r="2.3"/><path d="M3 19.5c.3-3.6 2.4-5.6 5.5-5.6s5.2 2 5.5 5.6"/><path d="M14 14.6c.8-.6 1.7-.9 2.8-.9 2.4 0 4 1.7 4.3 4.8"/>'),
    history: sv('<path d="M4.8 13.5A7.5 7.5 0 106.4 7"/><path d="M6.2 3.6v3.6h3.6"/><path d="M12 8v4.4l2.9 1.8"/>'),
    gear: sv(`<path d="${gearPath}"/><circle cx="12" cy="12" r="3"/>`),
    ham: sv('<path d="M3.5 6h17M3.5 12h17M3.5 18h17"/>'),
    back: sv('<path d="M20.5 12H4M10.5 5.5L4 12l6.5 6.5"/>'),
    chev: sv('<path d="M6.5 9.5l5.5 5.5 5.5-5.5"/>'),
    x: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
    sync: sv('<path d="M19.6 12.5a7.6 7.6 0 01-13.4 4.4M4.4 11.5a7.6 7.6 0 0113.4-4.4"/><path d="M18.3 3.7v3.7h-3.7M5.7 20.3v-3.7h3.7"/>'),
    scanic: sv('<path d="M19.6 12.5a7.6 7.6 0 01-13.4 4.4M4.4 11.5a7.6 7.6 0 0113.4-4.4"/><path d="M18.3 3.7v3.7h-3.7M5.7 20.3v-3.7h3.7"/><path d="M12 8.6V12l2.3 1.5"/>'),
    folderShield: sv('<path d="M3 6.5a1.2 1.2 0 011.2-1.2h4.6l2 2.2h9a1.2 1.2 0 011.2 1.2v9.6a1.2 1.2 0 01-1.2 1.2H4.2A1.2 1.2 0 013 18.3z"/><path d="M15 10.6c1 .7 2 1 3 1v1.6c0 1.6-1.1 2.6-3 3.2-1.9-.6-3-1.6-3-3.2v-1.6c1 0 2-.3 3-1z"/>'),
    building: sv('<path d="M4.5 20.5V4.5a1 1 0 011-1h7.5a1 1 0 011 1v16M14 9.5h4.5a1 1 0 011 1v10M2.5 20.5h19"/><path d="M7.5 7h1.2M10.3 7h1.2M7.5 10.5h1.2M10.3 10.5h1.2M7.5 14h1.2M10.3 14h1.2M16.5 13h.5M16.5 16.5h.5"/>'),
    cup: sv('<path d="M4.5 9h12v5.5a5 5 0 01-5 5h-2a5 5 0 01-5-5z"/><path d="M16.5 10.5h1.2a2.5 2.5 0 010 5h-1.6"/><path d="M8.2 3.5c-.8 1 .8 2-.1 3M11.8 3.5c-.8 1 .8 2-.1 3"/>'),
    info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.6v.4"/>'),
    filter: sv('<path d="M3.5 5h17l-6.5 7.5v6l-4 2v-8z"/>'),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    chip: sv('<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9.5" y="9.5" width="5" height="5" rx=".5"/><path d="M9 3v3M12 3v3M15 3v3M9 18v3M12 18v3M15 18v3M3 9h3M3 12h3M3 15h3M18 9h3M18 12h3M18 15h3"/>'),
    core: sv('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 7.6c1.4 1 2.8 1.4 4.2 1.4v2.4c0 2.3-1.5 3.8-4.2 4.6-2.7-.8-4.2-2.3-4.2-4.6V9c1.4 0 2.8-.4 4.2-1.4z"/>'),
    power: sv('<path d="M12 3.5v8"/><path d="M7.2 6.6a7.5 7.5 0 109.6 0"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 018 0v3"/><path d="M12 14.5v2"/>'),
    hello: sv('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5c1.9 1.9 5.1 1.9 7 0"/><path d="M9 9.5v1M15 9.5v1"/>'),
    phone: sv('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'),
    globe: sv('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.7 5.2 3.7 8.5s-1.2 6.1-3.7 8.5c-2.5-2.4-3.7-5.2-3.7-8.5s1.2-6.1 3.7-8.5z"/>'),
    disk: sv('<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M7 14h.5M10 14h7"/>'),
    battery: sv('<rect x="3" y="7.5" width="16" height="9" rx="1.5"/><path d="M21 10.5v3"/><path d="M5.5 10v4h6v-4z"/>'),
    apps: sv('<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>'),
    clock: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>'),
    cloud: sv('<path d="M7 18.5a4 4 0 01-.6-8 5.5 5.5 0 0110.6-1.4A4.2 4.2 0 0117.5 18.5z"/>'),
    folder: sv('<path d="M3 6.5a1.2 1.2 0 011.2-1.2h4.6l2 2.2h9a1.2 1.2 0 011.2 1.2v9.6a1.2 1.2 0 01-1.2 1.2H4.2A1.2 1.2 0 013 18.3z"/>'),
  };
  // status badges: green check, yellow "!", red "X"
  const B = {
    ok: '<svg class="ws-bdg" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.5" fill="#107c10"/><path d="M4.6 8.3l2.2 2.2 4.6-4.7" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg class="ws-bdg" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.5" fill="#ffb900"/><path d="M8 4.2v4.6" stroke="#1a1a1a" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.4" r="1" fill="#1a1a1a"/></svg>',
    err: '<svg class="ws-bdg" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.5" fill="#c42b1c"/><path d="M5.4 5.4l5.2 5.2M10.6 5.4l-5.2 5.2" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>',
  };
  const APPICON = '<svg viewBox="0 0 32 32"><path d="M16 2.6c3.7 2.6 7.5 3.9 11.3 3.9v8.2c0 7-4.1 12-11.3 14.9C8.8 26.7 4.7 21.7 4.7 14.7V6.5c3.8 0 7.6-1.3 11.3-3.9z" fill="#2b88d8"/><path d="M16 2.6c3.7 2.6 7.5 3.9 11.3 3.9v8.2c0 7-4.1 12-11.3 14.9z" fill="#0f62b6"/><path d="M16 7.4c2.5 1.6 5 2.4 7.3 2.5v4.9c0 4.6-2.6 7.9-7.3 10.1-4.7-2.2-7.3-5.5-7.3-10.1V9.9c2.3-.1 4.8-.9 7.3-2.5z" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.3"/></svg>';

  const NAV = [
    ['home', 'Home', 'home'], ['virus', 'Virus & threat protection', 'shield'], ['account', 'Account protection', 'person'],
    ['firewall', 'Firewall & network protection', 'wave'], ['apps', 'App & browser control', 'appwin'], ['device', 'Device security', 'laptop'],
    ['health', 'Device performance & health', 'heart'], ['family', 'Family options', 'family'], ['history', 'Protection history', 'history'],
  ];
  const PARENT = { scanopts: 'virus', allowed: 'virus', mset: 'virus', updates: 'virus', ransom: 'virus', 'fw-Domain': 'firewall', 'fw-Private': 'firewall', 'fw-Public': 'firewall' };
  const ARGS = { home: 'home', virus: 'virus', threat: 'virus', history: 'history', protectionhistory: 'history', settings: 'mset', threatsettings: 'mset', firewall: 'firewall', network: 'firewall',
    scanoptions: 'scanopts', allowed: 'allowed', updates: 'updates', ransomware: 'ransom', account: 'account', appbrowser: 'apps', apps: 'apps', device: 'device', devicesecurity: 'device',
    health: 'health', perfhealth: 'health', family: 'family', prefs: 'prefs', settingspage: 'prefs' };
  const NETS = [['Domain', 'building', 'Domain network', 'Networks at a workplace that are joined to a domain.', 'domain'],
    ['Private', 'home', 'Private network', 'Networks at home or work, where you know and trust the people and devices on the network, and where your device is set to discoverable.', 'private'],
    ['Public', 'cup', 'Public network', 'Networks in public places such as airports or coffee shops, where your device is set to not discoverable.', 'public']];
  const SCANS = { // kind passed to SEC.scan, how long it takes in-game, how many files it counts up to
    quick: { label: 'Quick scan', kind: 'Quick scan', dur: 5000, files: 48211 },
    full: { label: 'Full scan', kind: 'Full scan', dur: 8000, files: 412887 },
    custom: { label: 'Custom scan', kind: 'Custom scan', dur: 4000, files: 9312 },
    offline: { label: 'Microsoft Defender Antivirus (offline scan)', kind: 'Full scan', dur: 8000, files: 412887 },
  };
  const SCAN_OPTS = [
    ['quick', 'Quick scan', 'Checks folders in your system where threats are commonly found.'],
    ['full', 'Full scan', 'Checks all files and running programs on your hard disk. This scan could take longer than one hour.'],
    ['custom', 'Custom scan', 'Choose which files and locations you want to check.'],
    ['offline', 'Microsoft Defender Antivirus (offline scan)', 'Some malicious software can be particularly difficult to remove from your device. Microsoft Defender Antivirus (offline scan) can help find and remove them using up-to-date threat definitions. This will restart your device and will take about 15 minutes.'],
  ];
  const ACT_LABEL = { remove: 'Remove', quarantine: 'Quarantine', allow: 'Allow on device' };
  const H_TITLE = { found: 'Remediation incomplete', quarantined: 'Threat quarantined', removed: 'Threat removed', allowed: 'Threat allowed' };
  const H_STATUS = { found: 'Active', quarantined: 'Quarantined', removed: 'Removed', allowed: 'Allowed' };
  const H_NOTE = {
    found: 'Active threats haven\'t been remediated and are running on your device.',
    quarantined: 'Quarantined files are in a restricted area where they can\'t harm your device. They will be removed automatically.',
    removed: 'This threat or app was removed from your device.',
    allowed: 'Allowed threats are items that have been identified as threats, but you have allowed to run on your device.',
  };
  const FILTERS = { all: 'All recent items', found: 'Recommendations', quarantined: 'Quarantined items', removed: 'Removed items', allowed: 'Allowed threats',
    'sev:Severe': 'Severe', 'sev:High': 'High', 'sev:Medium': 'Medium', 'sev:Low': 'Low' };
  const FALLBACK = { rtp: true, cloud: true, sample: true, tamper: true, defs: '1.421.1844.0', defsT: Date.now() - 3 * 3600000, lastScan: Date.now() - 26 * 3600000, lastScanType: 'Quick scan',
    lastScanFiles: 48211, threats: [], history: [], firewall: { Domain: true, Private: true, Public: true } };

  // SEC has no "Don't allow" (take a threat off the allowed list). Like the real thing, the file is still on disk,
  // so it goes back to undetected and the next scan finds it again. Logged like the other threat actions.
  function disallowThreat(w, pcName, id, by) {
    const pc = w.pcs && w.pcs[pcName], t = pc && pc.defender.threats.find(x => x.id === id);
    if (!t || t.status !== 'allowed') return;
    t.status = 'hidden';
    SEC.stamp(w, `pc:${pcName}:threat:${id}`, 'disallow', by, t.name);
  }

  function mount(el, ctx) {
    el.innerHTML = `<div class="ws-app" tabindex="-1">
      <div class="ws-nav">
        <div class="ws-navtop">
          <button class="ws-ib" data-act="back" aria-label="Back" title="Back">${I.back}</button>
          <button class="ws-ib" data-act="ham" aria-label="Open Navigation" title="Open Navigation">${I.ham}</button>
        </div>
        <div class="ws-navlist" role="navigation" aria-label="Windows Security"></div>
        <div class="ws-navfoot"></div>
      </div>
      <div class="ws-main"><div class="ws-page"></div></div>
    </div>`;
    const root = el.querySelector('.ws-app'), navList = root.querySelector('.ws-navlist'), navFoot = root.querySelector('.ws-navfoot');
    const main = root.querySelector('.ws-main'), pageEl = root.querySelector('.ws-page');
    const S = { page: 'home', hist: [], collapsed: false, navOpen: false, choice: {}, openT: new Set(), openH: new Set(), filter: 'all', scanOpt: 'quick',
      job: null, upd: null, menu: null, menuAnchor: null, dlg: null, dlgCancel: null, uac: null, uacNo: null, machine: undefined, loc: {}, rendered: null };

    const W = () => ctx.world();
    const M = () => ctx.machine;
    const PC = () => { try { const p = ctx.pc ? ctx.pc() : null; return p && p.defender ? p : null; } catch (e) { return null; } };
    const DEF = () => { const p = PC(); return p ? p.defender : FALLBACK; };
    function loc() { // the toggles that only live in this window (cloud, samples, tamper, Dev Drive, Controlled folder access)
      const m = M();
      if (!S.loc[m]) { const d = DEF(); S.loc[m] = { cloud: d.cloud !== false, sample: d.sample !== false, tamper: d.tamper !== false, dev: true, cfa: false, sac: false }; }
      return S.loc[m];
    }
    function look() { if (!PC()) return; SEC.pcRead(W(), M(), 'defender', 'gui'); ctx.changed(); }
    const isLookPage = p => p === 'virus' || p === 'history';
    const job = () => (S.job && S.job.machine === M() ? S.job : null);
    const found = d => d.threats.filter(t => t.status === 'found');

    // ---------- status (what the Home tiles, nav badges and sections show) ----------
    function vStat(d) {
      const j = job();
      if (found(d).length) return { lvl: 'err', text: 'Threats found. Start the recommended actions.', btn: ['Start actions', 'startActions'] };
      if (!d.rtp) return { lvl: 'err', text: 'Real-time protection is off, leaving your device vulnerable.', btn: ['Turn on', 'rtpOn'] };
      if (j) return { lvl: '', text: `${j.label} running...` };
      if (!d.lastScan || Date.now() - d.lastScan > 7 * DAY) return { lvl: 'warn', text: 'A scan is recommended.', btn: ['Scan now', 'homeScan'] };
      return { lvl: 'ok', text: 'No action needed.' };
    }
    function fwStat(d) {
      const off = NETS.filter(n => d.firewall && d.firewall[n[0]] === false);
      if (!off.length) return { lvl: 'ok', text: 'No action needed.' };
      return { lvl: 'err', text: off.length === 1 ? `${off[0][0]} firewall is off. Your device may be vulnerable.` : 'Firewalls are off. Your device may be vulnerable.' };
    }

    // ---------- little builders ----------
    const link = (label, act, data) => `<button class="ws-link" data-act="${act || 'noop'}"${data || ''}>${esc(label)}</button>`;
    const goLink = (label, p) => link(label, 'go', ` data-p="${p}"`);
    const head = (ic, title, sub) => `<div class="ws-ph"><div class="ws-phic">${I[ic]}</div><div class="ws-pht"><h1 class="ws-h1">${esc(title)}</h1>${sub ? `<p class="ws-sub">${esc(sub)}</p>` : ''}</div></div>`;
    const sec = (ic, title, body, lvl) => `<section class="ws-sec"><div class="ws-secic">${I[ic]}${lvl ? B[lvl] : ''}</div><div class="ws-secb"><h2 class="ws-h2">${esc(title)}</h2>${body}</div></section>`;
    const links = arr => `<div class="ws-links">${arr.join('')}</div>`;
    const SIDE = `<aside class="ws-side">
      <div><h3 class="ws-h4">Do you have a question?</h3>${link('Get help')}</div>
      <div><h3 class="ws-h4">Who's protecting me?</h3>${link('Manage providers')}</div>
      <div><h3 class="ws-h4">Help improve Windows Security</h3>${link('Give us feedback')}</div>
      <div><h3 class="ws-h4">Change your privacy settings</h3><p>View and change privacy settings for your Windows 11 Pro device.</p>${links([link('Privacy settings'), link('Privacy dashboard'), link('Privacy Statement')])}</div>
    </aside>`;
    const cols = (body, side) => `<div class="ws-cols"><div class="ws-col">${body}</div>${side === false ? '' : SIDE}</div>`;
    const sw = (k, on, label, dis) => `<div class="ws-tog"><button class="ws-sw${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-act="tog" data-k="${k}"${dis ? ' disabled' : ''}><i></i></button><span>${on ? 'On' : 'Off'}</span></div>`;
    const radio = (name, val, on, label, desc, data) => `<label class="ws-radio"><input type="radio" name="${esc(name)}" value="${esc(val)}"${on ? ' checked' : ''}${data || ''}><span class="ws-rt"><span class="ws-rl">${esc(label)}</span>${desc ? `<span class="ws-rd">${esc(desc)}</span>` : ''}</span></label>`;
    const stLine = (lvl, text) => `<p class="ws-st">${B[lvl]}<span>${esc(text)}</span></p>`;
    function scanLasted(kind) {
      if (kind === 'Full scan') return '1 hour 6 minutes 41 seconds';
      if (kind === 'Custom scan') return '1 minute 53 seconds';
      return '4 minutes 12 seconds';
    }

    // ---------- Current threats ----------
    function scanBlock(j) {
      const fr = Math.min(1, (Date.now() - j.start) / j.dur);
      return `<p class="ws-scanlbl">${esc(j.label)} running...</p>
        <div class="ws-prog" role="progressbar" aria-label="${esc(j.label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(fr * 100)}"><i data-scan="bar" style="width:${(fr * 100).toFixed(1)}%"></i></div>
        <p>Estimated time remaining: <span data-scan="eta">${etaOf(j, fr)}</span></p>
        <p><span data-scan="files">${filesOf(j, fr)}</span> files scanned</p>
        <button class="ws-btn" data-act="cancelScan">Cancel</button>
        <p class="ws-dim ws-gap">You can keep working while we scan.</p>`;
    }
    const etaOf = (j, fr) => { const s = Math.max(0, Math.ceil((1 - fr) * j.dur / 1000)); return `00:${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
    const filesOf = (j, fr) => Math.floor(j.files * (1 - Math.pow(1 - fr, 1.6)));
    function lastScanLines(d) {
      if (!d.lastScan) return '<p>No scans have been run on this device.</p>';
      const n = d.threats.filter(t => t.t && t.t >= d.lastScan - 5000).length;
      return `<p>Last scan: ${fmtDT(d.lastScan)} (${esc(String(d.lastScanType || 'Quick scan').toLowerCase())})</p>
        <p>${n} threats found.</p>
        <p>Scan lasted ${scanLasted(d.lastScanType)}</p>
        <p>${esc(d.lastScanFiles)} files scanned.</p>`;
    }
    function threatRow(t) {
      const open = S.openT.has(t.id), ch = S.choice[t.id] || t.recommended || 'quarantine';
      return `<div class="ws-thr${open ? ' open' : ''}">
        <button class="ws-thh" data-act="thToggle" data-id="${esc(t.id)}" aria-expanded="${open}">
          <span class="ws-thic sev-${esc(t.alert)}">${I.shieldX}</span>
          <span class="ws-thm"><span class="ws-thn">${esc(t.name)}</span><span class="ws-thd">${fmtDT(t.t)} (Active)</span></span>
          <span class="ws-thl sev-${esc(t.alert)}">${esc(t.alert)}</span>
          <span class="ws-chev">${I.chev}</span>
        </button>
        ${open ? `<div class="ws-thx" role="radiogroup" aria-label="${esc('Action for ' + t.name)}">
          ${['remove', 'quarantine', 'allow'].map(a => radio('ws-ta-' + t.id, a, ch === a, ACT_LABEL[a], '', ` data-id="${esc(t.id)}"`)).join('')}
          ${link('See details', 'thDetails', ` data-id="${esc(t.id)}"`)}
        </div>` : ''}
      </div>`;
    }
    function currentThreats(d, where) {
      const j = job();
      const lk = where === 'virus' ? [goLink('Scan options', 'scanopts'), goLink('Allowed threats', 'allowed'), goLink('Protection history', 'history')]
        : [goLink('Allowed threats', 'allowed'), goLink('Protection history', 'history')];
      if (j) return scanBlock(j);
      const f = found(d);
      if (f.length) {
        return `<p>Threats found. Start the recommended actions.</p>
          <div class="ws-thrs">${f.map(threatRow).join('')}</div>
          <button class="ws-btn pri ws-gap" data-act="startActions">Start actions</button>
          <div class="ws-meta">${lastScanLines(d)}</div>${links(lk)}`;
      }
      const old = !d.lastScan || Date.now() - d.lastScan > 7 * DAY;
      const days = d.lastScan ? Math.floor((Date.now() - d.lastScan) / DAY) : 0;
      return `<p>No current threats.</p>${lastScanLines(d)}
        ${old ? stLine('warn', d.lastScan ? `A scan is recommended. Your device hasn't been scanned in ${days} days.` : 'A scan is recommended.') : ''}
        ${where === 'virus' ? '<button class="ws-btn pri ws-gap" data-act="scan" data-k="quick">Quick scan</button>' : ''}
        ${links(lk)}`;
    }

    // ---------- pages ----------
    const PAGES = {};
    function tile(p, ic, title, st) {
      return `<div class="ws-tile" role="button" tabindex="0" data-act="go" data-p="${p}" aria-label="${esc(title + '. ' + st.text)}">
        <div class="ws-tic">${I[ic]}${st.lvl ? B[st.lvl] : ''}</div>
        <div class="ws-tt">${esc(title)}</div>
        <div class="ws-ts">${esc(st.text)}</div>
        ${st.btn ? `<button class="ws-btn" data-act="${st.btn[1]}">${esc(st.btn[0])}</button>` : ''}
      </div>`;
    }
    PAGES.home = d => {
      const ok = { lvl: 'ok', text: 'No action needed.' };
      return `<div class="ws-home"><h1 class="ws-h1">Security at a glance</h1>
        <p class="ws-sub">See what's happening with the security and health of your device and take any actions needed.</p>
        <div class="ws-tiles">
          ${tile('virus', 'shield', 'Virus & threat protection', vStat(d))}
          ${tile('account', 'person', 'Account protection', ok)}
          ${tile('firewall', 'wave', 'Firewall & network protection', fwStat(d))}
          ${tile('apps', 'appwin', 'App & browser control', ok)}
          ${tile('device', 'laptop', 'Device security', { text: 'View status and manage hardware security features' })}
          ${tile('health', 'heart', 'Device performance & health', ok)}
          ${tile('family', 'family', 'Family options', { text: 'Manage how your family uses their devices.' })}
        </div></div>`;
    };
    PAGES.virus = d => {
      const f = found(d).length, old = !d.lastScan || Date.now() - d.lastScan > 7 * DAY;
      const setBody = d.rtp ? `<p>No action needed.</p>${links([goLink('Manage settings', 'mset')])}`
        : `<p>Real-time protection is off, leaving your device vulnerable.</p><button class="ws-btn pri" data-act="rtpOn">Turn on</button>${links([goLink('Manage settings', 'mset')])}`;
      return head('shield', 'Virus & threat protection', 'Protection for your device against threats.') + cols(
        sec('scanic', 'Current threats', currentThreats(d, 'virus'), f ? 'err' : (old && !job() ? 'warn' : '')) +
        sec('gear', 'Virus & threat protection settings', setBody, d.rtp ? '' : 'err') +
        sec('sync', 'Virus & threat protection updates', `<p>Security intelligence is up to date.</p><p>Last update: ${fmtDT(d.defsT)}</p>${links([goLink('Protection updates', 'updates')])}`) +
        sec('folderShield', 'Ransomware protection', `<p>No action needed.</p>${links([goLink('Manage ransomware protection', 'ransom')])}`));
    };
    PAGES.scanopts = d => {
      const j = job();
      return head('shield', 'Scan options', 'Run a scan from the available options on this page.') + cols(
        `<div class="ws-block">${currentThreats(d, 'opts')}</div>
        <div class="ws-opts" role="radiogroup" aria-label="Scan options">${SCAN_OPTS.map(o => radio('ws-so', o[0], S.scanOpt === o[0], o[1], o[2])).join('')}</div>
        <button class="ws-btn pri" data-act="scanNow"${j ? ' disabled' : ''}>Scan now</button>`);
    };
    PAGES.allowed = d => {
      const al = d.threats.filter(t => t.status === 'allowed');
      return head('shield', 'Allowed threats', 'Allowed threats are items that have been identified as threats, but you have allowed to run on your device.') + cols(
        al.length ? `<div class="ws-alist">${al.map(t => `<div class="ws-arow"><span class="ws-thic sev-${esc(t.alert)}">${I.shield}</span>
            <div class="ws-thm"><span class="ws-thn">${esc(t.name)}</span><span class="ws-thd">${esc(t.alert)} &middot; ${esc(t.file)}</span></div>
            <button class="ws-btn" data-act="disallow" data-id="${esc(t.id)}">Don't allow</button></div>`).join('')}</div>`
          : '<p class="ws-gap">There are no allowed threats.</p>');
    };
    function setting(k, title, desc, on, dis, warn, extra) {
      return `<div class="ws-set"><h2 class="ws-h3">${esc(title)}</h2><p>${esc(desc)}</p>${sw(k, on, title, dis)}${!on && warn ? stLine(warn[0], warn[1]) : ''}${extra || ''}</div>`;
    }
    PAGES.mset = d => {
      const L = loc();
      return head('gear', 'Virus & threat protection settings', 'View and update Virus & threat protection settings for Microsoft Defender Antivirus.') + cols(
        setting('rtp', 'Real-time protection', 'Locates and stops malware from installing or running on your device. You can turn off this setting for a short time before it turns back on automatically.', d.rtp, false,
          ['err', 'Real-time protection is off, leaving your device vulnerable.']) +
        setting('dev', 'Dev Drive protection', 'Dev Drive protection scans for threats asynchronously on Dev Drive volumes to reduce performance impact.', L.dev && d.rtp, !d.rtp, null,
          d.rtp ? links([link('Learn more about Dev Drive')]) : `<p class="ws-dim">Dev Drive protection is unavailable because real-time protection is off.</p>`) +
        setting('cloud', 'Cloud-delivered protection', 'Provides increased and faster protection with access to the latest protection data in the cloud. Works best with Automatic sample submission turned on.', L.cloud, false,
          ['warn', 'Cloud-delivered protection is off. Your device may be vulnerable.']) +
        setting('sample', 'Automatic sample submission', 'Send sample files to Microsoft to help protect you and others from potential threats. We\'ll prompt you if the file we need is likely to contain personal information.', L.sample, false,
          ['warn', 'Automatic sample submission is off. Your device may be vulnerable.'], links([link('Submit a sample manually')])) +
        setting('tamper', 'Tamper Protection', 'Prevents others from tampering with important security features.', L.tamper, false,
          ['warn', 'Tamper protection is off. Your device may be vulnerable.'], links([link('Learn more')])) +
        `<div class="ws-set"><h2 class="ws-h3">Controlled folder access</h2><p>Protect files, folders, and memory areas on your device from unauthorized changes by unfriendly applications.</p>${links([goLink('Manage Controlled folder access', 'ransom')])}</div>
        <div class="ws-set"><h2 class="ws-h3">Exclusions</h2><p>Microsoft Defender Antivirus won't scan items that have been excluded. Excluded items could contain threats that make your device vulnerable.</p>${links([link('Add or remove exclusions')])}</div>
        <div class="ws-set"><h2 class="ws-h3">Notifications</h2><p>Microsoft Defender Antivirus will send notifications with critical information about the health and security of your device. You can specify which non-critical notifications you would like.</p>${links([link('Change notification settings')])}</div>`);
    };
    PAGES.updates = d => {
      const u = S.upd && S.upd.machine === M() ? S.upd : null;
      return head('sync', 'Protection updates', 'View info about your Microsoft Defender Antivirus security intelligence version, and check for updates.') + cols(
        `<h2 class="ws-h2 ws-gap">Security intelligence</h2>
        <p>Microsoft Defender Antivirus uses security intelligence to detect threats. We try to automatically download the most recent intelligence to protect your device against the newest threats. You can also manually check for updates.</p>
        <p class="ws-gap">Security intelligence version: ${esc(d.defs)}</p>
        <p>Version created on: ${fmtDT(d.defsT - 4 * 3600000)}</p>
        <p>Last update: ${fmtDT(d.defsT)}</p>
        ${u && u.phase === 'checking' ? '<p class="ws-gap">Checking for updates...</p><div class="ws-prog ind" role="progressbar" aria-label="Checking for updates"><i></i></div>'
          : (u ? `<div class="ws-gap">${stLine('ok', 'Security intelligence is up to date.')}</div>` : '')}
        <button class="ws-btn ws-gap" data-act="checkUpd"${u && u.phase === 'checking' ? ' disabled' : ''}>Check for updates</button>`);
    };
    PAGES.ransom = () => {
      const L = loc(), p = PC();
      return head('folderShield', 'Ransomware protection', 'Protect your files against threats like ransomware, and see how to restore files in case of an attack.') + cols(
        `<div class="ws-set"><h2 class="ws-h2">Controlled folder access</h2><p>Protect files, folders, and memory areas on your device from unauthorized changes by unfriendly applications.</p>${sw('cfa', L.cfa, 'Controlled folder access')}
          ${L.cfa ? links([link('Block history'), link('Protected folders'), link('Allow an app through Controlled folder access')]) : ''}</div>
        <div class="ws-set"><h2 class="ws-h2">Ransomware data recovery</h2><p>You may be able to recover files in these accounts in case of a ransomware attack.</p>
          <div class="ws-od"><span class="ws-odic">${I.cloud}</span><div><b>OneDrive</b><br>${esc((p && p.user ? p.user : 'user') + '@mochi.local')}<br><span class="ws-dim">Free account with file recovery for individual files.</span></div></div>
          ${links([link('View files')])}</div>`);
    };
    PAGES.account = () => head('person', 'Account protection', 'Security for your account and sign-in.') + cols(
      sec('hello', 'Windows Hello', '<p>Windows Hello is set up. Sign in faster and more securely with your PIN, fingerprint, or face recognition.</p>' + links([link('Manage sign-in options')]), 'ok') +
      sec('phone', 'Dynamic lock', '<p>Windows can lock when devices paired to your PC go out of range.</p>' + links([link('Dynamic lock settings')])));
    PAGES.firewall = d => head('wave', 'Firewall & network protection', 'Who and what can access your networks.') + cols(
      `<div class="ws-nets">${NETS.map(([k, ic, label]) => {
        const on = !(d.firewall && d.firewall[k] === false);
        return `<button class="ws-net" data-act="go" data-p="fw-${k}"><span class="ws-secic">${I[ic]}${B[on ? 'ok' : 'err']}</span>
          <span class="ws-netm"><span class="ws-netn">${esc(label)}${k === 'Domain' ? ' (active)' : ''}</span><span>${on ? 'Firewall is on.' : 'Firewall is off.'}</span></span></button>`;
      }).join('')}</div>
      <div class="ws-links ws-fwl">${['Allow an app through firewall', 'Network and Internet troubleshooter', 'Firewall notification settings', 'Advanced settings', 'Restore firewalls to default'].map(l => link(l)).join('')}</div>`);
    for (const [k, ic, label, desc, word] of NETS) {
      PAGES['fw-' + k] = d => {
        const on = !(d.firewall && d.firewall[k] === false);
        return head(ic, label, desc) + cols(
          `<p class="ws-managed">${I.info}<span>Some settings are managed by your organization.</span></p>
          <h2 class="ws-h3 ws-gap">Active ${word} networks</h2>
          <p class="ws-netname">${k === 'Domain' ? `${I.building}<span>mochi.local</span>` : '<span>Not connected</span>'}</p>
          <div class="ws-set"><h2 class="ws-h3">Microsoft Defender Firewall</h2><p>Helps protect your device while on a ${word} network.</p>${sw('fw' + k, on, 'Microsoft Defender Firewall', true)}${on ? '' : stLine('err', `${label} firewall is off. Your device may be vulnerable.`)}</div>
          <div class="ws-set"><h2 class="ws-h3">Incoming connections</h2><p>Blocks all incoming connections, including those in the list of allowed apps.</p>
            <label class="ws-cb"><input type="checkbox" disabled><span>Blocks all incoming connections, including those in the list of allowed apps.</span></label></div>`);
      };
    }
    PAGES.apps = () => head('appwin', 'App & browser control', 'App protection and online security.') + cols(
      sec('appwin', 'Smart App Control', '<p>Smart App Control adds significant protection from new and emerging threats by blocking apps that are malicious or untrusted.</p><p>Smart App Control is off.</p>' + links([link('Smart App Control settings'), link('Learn more')])) +
      sec('globe', 'Reputation-based protection', '<p>These settings protect your device from malicious or potentially unwanted apps, files, and websites.</p>' + links([link('Reputation-based protection settings'), link('Learn more')]), 'ok') +
      sec('shieldOk', 'Exploit protection', '<p>Exploit protection is built into Windows to help protect your device against attacks. Out of the box, your device is already set up with the protection settings that work best for most people.</p>' + links([link('Exploit protection settings'), link('Learn more')]), 'ok'));
    PAGES.device = () => head('laptop', 'Device security', 'Security that comes built into your device.') + cols(
      sec('core', 'Core isolation', '<p>Virtualization-based security protects the core parts of your device.</p>' + links([link('Core isolation details')]), 'ok') +
      sec('chip', 'Security processor', '<p>Your security processor, called the trusted platform module (TPM), is providing additional encryption for your device.</p>' + links([link('Security processor details')]), 'ok') +
      sec('power', 'Secure boot', '<p>Secure boot is on, preventing malicious software from loading when your device starts up.</p>' + links([link('Learn more')]), 'ok') +
      sec('lock', 'Data encryption', '<p>Helps protect your data from unauthorized access in case your device is lost or stolen.</p>' + links([link('Manage BitLocker drive encryption')])) +
      `<div class="ws-gap2">${stLine('ok', 'Your device meets the requirements for standard hardware security.')}${links([link('Learn more')])}</div>`);
    PAGES.health = d => head('heart', 'Device performance & health', 'Reports on the health of your device.') + cols(
      `<h2 class="ws-h2 ws-gap">Health report</h2><p>Last scan date: ${fmtD(d.lastScan || Date.now())}</p>
      <div class="ws-hgrid">${[['disk', 'Storage capacity'], ['battery', 'Battery life'], ['apps', 'Apps and software'], ['clock', 'Windows Time service']].map(([ic, t]) =>
        `<div class="ws-hcell"><span class="ws-secic">${I[ic]}${B.ok}</span><span><b>${t}</b><br>No issues</span></div>`).join('')}</div>`);
    PAGES.family = () => head('family', 'Family options', 'Get what you need to simplify your family\'s digital life.') + cols(
      sec('family', 'Parental controls', '<p>Help protect your kids online. Choose which websites your kids can visit as they explore the web using Microsoft Edge.</p><p>Set good screen time habits. Choose when your kids can use their devices and how much time they spend on them.</p><p>Keep track of your child\'s digital life. Get weekly activity reports of your kids\' online activity.</p>' + links([link('View family settings')])) +
      sec('laptop', 'See your family\'s devices at a glance', '<p>Check the health and safety of your family\'s devices, and make sure they\'re up-to-date with the latest version of Windows 11.</p>' + links([link('View devices')])) +
      '<p class="ws-dim ws-gap2">Not all features are available in all markets.</p>');
    PAGES.prefs = d => {
      const v = esc(d.defs || '1.421.1844.0');
      return `<h1 class="ws-h1">Settings</h1>` + cols(
        `<div class="ws-set"><h2 class="ws-h2">Privacy settings</h2><p>View and change privacy settings for your Windows 11 Pro device.</p>${links([link('Privacy settings'), link('Privacy dashboard'), link('Privacy Statement')])}</div>
        <div class="ws-set"><h2 class="ws-h2">Security providers</h2><p>Manage the providers and apps that are protecting your device.</p>${links([link('Manage providers')])}</div>
        <div class="ws-set"><h2 class="ws-h2">Notifications</h2><p>Windows Security will send notifications with critical information about the health and security of your device. You can specify which non-critical notifications you would like.</p>${links([link('Manage notifications')])}</div>
        <div class="ws-set"><h2 class="ws-h2">About</h2><p>Antimalware Client Version: 4.18.24090.11<br>Engine Version: 1.1.24090.11<br>Antivirus Version: ${v}<br>Antispyware Version: ${v}</p>${links([link('Privacy Statement'), link('Third-party notices'), link('Terms of use')])}</div>`, false);
    };
    function histItems(d) {
      const out = [], seen = new Set();
      for (const t of d.threats) if (t.status === 'found') { seen.add(t.id); out.push({ key: 'f:' + t.id, kind: 'found', t: t.t, th: t, id: t.id, name: t.name, alert: t.alert, file: t.file }); }
      for (const e of d.history || []) { // newest first; one entry per threat, showing what happened to it last
        if (seen.has(e.id)) continue; seen.add(e.id);
        const th = d.threats.find(x => x.id === e.id) || null;
        let kind = { Quarantined: 'quarantined', Removed: 'removed', Allowed: 'allowed' }[e.status] || 'removed', restored = false;
        if (th && H_TITLE[th.status] && th.status !== 'found' && th.status !== kind) { restored = kind === 'quarantined' && th.status === 'allowed'; kind = th.status; }
        out.push({ key: `h:${e.id}:${e.t}`, kind, restored, t: e.t, th, id: e.id, name: e.name || (th && th.name), alert: e.alert || (th && th.alert) || 'Medium', file: e.file || (th && th.file) });
      }
      return out.sort((a, b) => (b.t || 0) - (a.t || 0));
    }
    const passFilter = x => S.filter === 'all' || (S.filter.startsWith('sev:') ? x.alert === S.filter.slice(4) : x.kind === S.filter);
    function hItem(x) {
      const open = S.openH.has(x.key), lvl = x.kind === 'found' ? 'err' : x.kind === 'allowed' ? 'warn' : 'ok';
      const acts = x.kind === 'quarantined' || x.kind === 'found';
      return `<div class="ws-hi${open ? ' open' : ''}">
        <button class="ws-hh" data-act="hToggle" data-k="${esc(x.key)}" aria-expanded="${open}">
          <span class="ws-hic">${I.shield}${B[lvl]}</span>
          <span class="ws-hm"><span class="ws-ht">${H_TITLE[x.kind]}</span><span class="ws-hd">${fmtDT(x.t)}</span></span>
          <span class="ws-chip sev-${esc(x.alert)}">${esc(x.alert)}</span>
          <span class="ws-chev">${I.chev}</span>
        </button>
        ${open ? `<div class="ws-hb">
          <p class="ws-hbt">${H_TITLE[x.kind]}</p>
          <p class="ws-hd">${fmtDT(x.t)}</p>
          <p><b>Detected:</b> ${esc(x.name)}</p>
          <p><b>Status:</b> ${H_STATUS[x.kind]}</p>
          <p class="ws-dim">${x.restored ? 'This item was restored from quarantine. It\'s allowed to run on your device, which could put your device at risk.' : H_NOTE[x.kind]}</p>
          <p class="ws-gap"><b>Date:</b> ${fmtDT(x.th && x.th.t ? x.th.t : x.t)}</p>
          ${x.th && x.th.category ? `<p><b>Category:</b> ${esc(x.th.category)}</p>` : ''}
          ${x.th && x.th.details ? `<p><b>Details:</b> ${esc(x.th.details)}</p>` : ''}
          <p class="ws-gap"><b>Affected items:</b></p>
          <p class="ws-path">file: ${esc(x.file)}</p>
          <div class="ws-hfoot">${link('Learn more')}${acts ? `<button class="ws-btn" data-act="hActions" data-k="${esc(x.key)}" aria-haspopup="menu">Actions <span class="ws-chev">${I.chev}</span></button>` : ''}</div>
        </div>` : ''}
      </div>`;
    }
    PAGES.history = d => {
      const all = histItems(d), items = all.filter(passFilter);
      const bar = `<div class="ws-hbar"><button class="ws-btn ws-fbtn" data-act="filters" aria-haspopup="menu">${I.filter}<span>Filters</span><span class="ws-chev">${I.chev}</span></button>
        ${S.filter !== 'all' ? `<span class="ws-fchip">${esc(FILTERS[S.filter])}<button data-act="clearFilter" aria-label="Clear filter" title="Clear filter">${I.x}</button></span>` : ''}</div>`;
      return head('history', 'Protection history', 'View the latest protection actions and recommendations from Windows Security.') + cols(
        bar + (items.length ? `<div class="ws-hlist">${items.map(hItem).join('')}</div>`
          : `<div class="ws-empty"><p class="ws-h3">${all.length ? 'No items match the filters' : 'No recent actions'}</p><p class="ws-dim">${all.length ? 'Try a different filter to see more items.' : 'Windows Security hasn\'t found any threats or taken any actions on this device.'}</p></div>`));
    };

    // ---------- render ----------
    function renderNav() {
      const d = DEF(), cur = PARENT[S.page] || S.page, bd = { virus: vStat(d).lvl, firewall: fwStat(d).lvl };
      const item = (id, label, ic) => `<button class="ws-ni${cur === id ? ' sel' : ''}" data-act="nav" data-p="${id}" title="${esc(label)}"${cur === id ? ' aria-current="page"' : ''}>
        <span class="ws-nic">${I[ic]}${bd[id] === 'err' || bd[id] === 'warn' ? B[bd[id]] : ''}</span><span class="ws-nl">${esc(label)}</span></button>`;
      navList.innerHTML = NAV.map(n => item(...n)).join('');
      navFoot.innerHTML = item('prefs', 'Settings', 'gear');
      root.querySelector('[data-act="back"]').disabled = !S.hist.length;
      root.classList.toggle('navopen', S.navOpen);
      root.classList.toggle('collapsed', S.collapsed);
    }
    function renderPage() {
      const same = S.rendered === S.page, top = main.scrollTop;
      pageEl.innerHTML = (PAGES[S.page] || PAGES.home)(DEF(), PC());
      pageEl.className = 'ws-page ws-p-' + S.page;
      main.scrollTop = same ? top : 0;
      S.rendered = S.page;
    }
    function render() {
      if (S.machine !== M()) { // sat down at a different PC
        S.machine = M(); S.page = 'home'; S.hist = []; S.choice = {}; S.openT.clear(); S.openH.clear(); S.filter = 'all'; S.rendered = null;
      }
      closeMenu();
      // keep keyboard focus on the same control across the redraw
      const ae = document.activeElement; let sel = null;
      if (ae && root.contains(ae) && ae.dataset && ae.dataset.act) {
        sel = `[data-act="${CSS.escape(ae.dataset.act)}"]`;
        for (const a of ['p', 'k', 'id']) if (ae.dataset[a]) sel += `[data-${a}="${CSS.escape(ae.dataset[a])}"]`;
      } else if (ae && root.contains(ae) && ae.name) sel = `input[name="${CSS.escape(ae.name)}"][value="${CSS.escape(ae.value)}"]`;
      const had = ae && root.contains(ae);
      renderNav(); renderPage();
      if (had && !(S.dlg && S.dlg.contains(ae))) { const n = sel && root.querySelector(sel); (n || root).focus({ preventScroll: true }); }
    }

    // ---------- navigation ----------
    function go(p) {
      if (!PAGES[p]) p = 'home';
      if (p !== S.page) { S.hist.push(S.page); if (S.hist.length > 50) S.hist.shift(); }
      S.page = p; S.navOpen = false;
      render();
      if (isLookPage(p)) look();
    }
    function back() {
      if (!S.hist.length) return;
      S.page = S.hist.pop(); S.navOpen = false;
      render();
      if (isLookPage(S.page)) look();
    }

    // ---------- dialogs (ContentDialog inside the window), menus, UAC ----------
    function closeDlg() { if (S.dlg) { S.dlg.remove(); S.dlg = null; S.dlgCancel = null; } }
    function dialog(o) { // { title, body (html), buttons: [{ label, primary, focus, act(box) }], cls }
      closeDlg(); closeMenu();
      const ov = document.createElement('div'); ov.className = 'ws-ovl';
      ov.innerHTML = `<div class="ws-dlg ${o.cls || ''}" role="dialog" aria-modal="true" aria-label="${esc(o.title)}"><div class="ws-dlgb"><h2 class="ws-dlgt">${esc(o.title)}</h2>${o.body}</div><div class="ws-dlgf"></div></div>`;
      const f = ov.querySelector('.ws-dlgf'); let focusBtn = null;
      for (const bt of o.buttons) {
        const b = document.createElement('button'); b.className = 'ws-btn' + (bt.primary ? ' pri' : ''); b.textContent = bt.label;
        b.addEventListener('click', e => { e.stopPropagation(); const box = ov; closeDlg(); if (bt.act) bt.act(box); });
        f.appendChild(b); if (bt.focus) focusBtn = b;
      }
      root.appendChild(ov); S.dlg = ov;
      const cancel = o.buttons.find(b => /^(no|cancel|ok)$/i.test(b.label));
      S.dlgCancel = () => { closeDlg(); if (cancel && cancel.act) cancel.act(ov); };
      (focusBtn || f.querySelector('.ws-btn')).focus();
      return ov;
    }
    function closeMenu() { if (S.menu) { S.menu.remove(); S.menu = null; S.menuAnchor = null; } }
    function openMenu(anchor, items) { // items: [{ label, act, check }] | { sep } | { head }
      closeMenu();
      const m = document.createElement('div'); m.className = 'ws-menu'; m.setAttribute('role', 'menu');
      for (const it of items) {
        if (it.sep) { m.insertAdjacentHTML('beforeend', '<div class="ws-msep" role="separator"></div>'); continue; }
        if (it.head) { m.insertAdjacentHTML('beforeend', `<div class="ws-mh">${esc(it.head)}</div>`); continue; }
        const b = document.createElement('button'); b.className = 'ws-mi'; b.setAttribute('role', it.check != null ? 'menuitemradio' : 'menuitem');
        if (it.check != null) b.setAttribute('aria-checked', String(!!it.check));
        b.innerHTML = `${it.check != null ? `<span class="ws-mck">${it.check ? I.check : ''}</span>` : ''}<span>${esc(it.label)}</span>`;
        b.addEventListener('click', e => { e.stopPropagation(); closeMenu(); it.act(); });
        m.appendChild(b);
      }
      root.appendChild(m); S.menu = m; S.menuAnchor = anchor;
      const r = root.getBoundingClientRect(), a = anchor.getBoundingClientRect(), sx = r.width / root.offsetWidth || 1;
      let x = (a.left - r.left) / sx, y = (a.bottom - r.top) / sx + 4;
      if (x + m.offsetWidth > root.clientWidth - 4) x = Math.max(4, (a.right - r.left) / sx - m.offsetWidth);
      if (y + m.offsetHeight > root.clientHeight - 4) y = Math.max(4, (a.top - r.top) / sx - m.offsetHeight - 4);
      m.style.left = x + 'px'; m.style.top = y + 'px';
      const first = m.querySelector('.ws-mi'); if (first) first.focus();
    }
    function closeUac() { if (S.uac) { S.uac.remove(); S.uac = null; S.uacNo = null; } }
    function uac(onYes, onNo) { // User Account Control: dims the whole desktop (the secure desktop) until Yes or No
      closeUac(); closeMenu();
      const bg = document.createElement('div'); bg.className = 'ws-uacbg';
      bg.innerHTML = `<div class="ws-uac" role="dialog" aria-modal="true" aria-label="User Account Control">
        <div class="ws-uac-cap"><span>User Account Control</span><button class="ws-uac-x" aria-label="Close">${I.x}</button></div>
        <div class="ws-uac-b">
          <p class="ws-uac-q">Do you want to allow this app to make changes to your device?</p>
          <div class="ws-uac-app"><i>${APPICON}</i><b>Windows Security</b></div>
          <p>Verified publisher: Microsoft Windows</p>
          <div class="ws-uac-more" hidden><p>Program location: "C:\\Windows\\System32\\SecurityHealthHost.exe" {7a7b8c6d-2d8a-4b64-9f04-2f6a2c4fa1d2} -Embedding</p><p class="ws-link">Show information about the publisher's certificate</p></div>
          <button class="ws-link ws-uac-det">Show more details</button>
        </div>
        <div class="ws-uac-f"><button class="ws-btn pri ws-uac-y">Yes</button><button class="ws-btn ws-uac-n">No</button></div>
      </div>`;
      const no = () => { closeUac(); root.focus({ preventScroll: true }); if (onNo) onNo(); };
      bg.querySelector('.ws-uac-y').addEventListener('click', () => { closeUac(); onYes(); });
      bg.querySelector('.ws-uac-n').addEventListener('click', no);
      bg.querySelector('.ws-uac-x').addEventListener('click', no);
      bg.querySelector('.ws-uac-det').addEventListener('click', e => { const more = bg.querySelector('.ws-uac-more'); more.hidden = !more.hidden; e.currentTarget.textContent = more.hidden ? 'Show more details' : 'Hide details'; });
      bg.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); no(); }
        else if (e.key === 'Tab') trapTab(e, bg);
      });
      bg.addEventListener('pointerdown', e => e.stopPropagation());
      ctx.layer.appendChild(bg); S.uac = bg; S.uacNo = no;
      bg.querySelector('.ws-uac-n').focus();
    }
    function trapTab(e, box) {
      const f = [...box.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="0"]')].filter(x => x.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }

    // ---------- actions ----------
    function startScan(k) {
      if (job() || S.job) return;
      const o = SCANS[k] || SCANS.quick;
      S.job = Object.assign({ machine: M(), start: Date.now() }, o);
      S.job.timer = setInterval(tick, 200);
      render();
    }
    function tick() {
      const j = S.job; if (!j) return;
      const fr = Math.min(1, (Date.now() - j.start) / j.dur);
      if (fr >= 1) {
        clearInterval(j.timer); S.job = null;
        const w = W();
        if (w.pcs && w.pcs[j.machine]) { SEC.scan(w, j.machine, j.kind, 'gui'); ctx.changed(); }
        render();
        return;
      }
      root.querySelectorAll('[data-scan="bar"]').forEach(n => { n.style.width = (fr * 100).toFixed(1) + '%'; n.parentElement.setAttribute('aria-valuenow', Math.round(fr * 100)); });
      root.querySelectorAll('[data-scan="eta"]').forEach(n => { n.textContent = etaOf(j, fr); });
      root.querySelectorAll('[data-scan="files"]').forEach(n => { n.textContent = filesOf(j, fr); });
    }
    function cancelScan() { if (!S.job) return; clearInterval(S.job.timer); S.job = null; render(); }
    function scanNow() {
      const k = S.scanOpt;
      if (k === 'custom') {
        const p = PC(), u = p && p.user ? p.user : 'user';
        const dirs = ['C:\\', `C:\\Users\\${u}`, `C:\\Users\\${u}\\Documents`, `C:\\Users\\${u}\\Downloads`, `C:\\Users\\${u}\\AppData`, 'C:\\Program Files'];
        dialog({ title: 'Select Folder', body: `<p>Choose a folder to scan.</p><div class="ws-dirs" role="radiogroup" aria-label="Folder">${dirs.map((x, i) => radio('ws-dir', x, i === 0, x, '')).join('')}</div>`,
          buttons: [{ label: 'Select Folder', primary: true, act: () => startScan('custom') }, { label: 'Cancel' }] });
      } else if (k === 'offline') {
        dialog({ title: 'Save your work before you continue', body: '<p>Your device will restart to run Microsoft Defender Antivirus (offline scan). The scan will take about 15 minutes, and your device will restart again when it\'s done.</p>',
          buttons: [{ label: 'Scan', primary: true, act: () => uac(() => startScan('offline')) }, { label: 'Cancel', focus: true }] });
      } else startScan(k);
    }
    function confirmAllow(names, run) {
      dialog({ title: 'Allow this threat on your device?', cls: 'warn',
        body: `<p>Allowing this threat could harm your device. Windows Security won't remove it, won't warn you about it again, and it will be able to run on your device.</p>
          <ul class="ws-ul">${names.map(n => `<li>${esc(n)}</li>`).join('')}</ul><p>Are you sure you want to allow it?</p>`,
        buttons: [{ label: 'Yes', primary: true, act: run }, { label: 'No', focus: true }] });
    }
    function startActions() {
      const d = DEF(); if (!PC()) return;
      const plan = found(d).map(t => [t.id, t.name, S.choice[t.id] || t.recommended || 'quarantine']);
      if (!plan.length) return;
      const run = () => {
        const w = W();
        for (const [id, , act] of plan) { SEC.threatAction(w, M(), id, act, 'gui'); delete S.choice[id]; S.openT.delete(id); }
        ctx.changed(); render();
      };
      const allows = plan.filter(p => p[2] === 'allow');
      if (allows.length) confirmAllow(allows.map(p => p[1]), run); else run();
    }
    function threatDo(id, act) {
      if (!PC()) return;
      const t = DEF().threats.find(x => x.id === id); if (!t) return;
      const run = () => { SEC.threatAction(W(), M(), id, act, 'gui'); delete S.choice[id]; S.openT.delete(id); ctx.changed(); render(); };
      if (act === 'allow') confirmAllow([t.name], run); else run();
    }
    function restore(id) {
      const t = DEF().threats.find(x => x.id === id); if (!t || !PC()) return;
      dialog({ title: 'Restore this item?', cls: 'warn',
        body: `<p>This item was identified as a threat. Restoring it from quarantine lets it run on your device again, which could harm your device.</p><ul class="ws-ul"><li>${esc(t.name)}</li></ul><p>Are you sure you want to restore it?</p>`,
        buttons: [{ label: 'Yes', primary: true, act: () => uac(() => { SEC.restoreThreat(W(), M(), id, 'gui'); ctx.changed(); render(); }) }, { label: 'No', focus: true }] });
    }
    function threatDetails(id) {
      const t = DEF().threats.find(x => x.id === id); if (!t) return;
      const st = { found: 'Active', quarantined: 'Quarantined', removed: 'Removed', allowed: 'Allowed' }[t.status] || 'Active';
      dialog({ title: t.name, cls: 'details',
        body: `<dl class="ws-dl"><dt>Alert level:</dt><dd>${esc(t.alert)}</dd><dt>Status:</dt><dd>${st}</dd><dt>Date:</dt><dd>${fmtDT(t.t)}</dd><dt>Category:</dt><dd>${esc(t.category)}</dd><dt>Details:</dt><dd>${esc(t.details)}</dd></dl>
          ${links([link('Learn more')])}
          <p class="ws-gap"><b>Affected items:</b></p><p class="ws-path">file: ${esc(t.file)}</p>`,
        buttons: [{ label: 'OK', primary: true }] });
    }
    function toggle(k, btn) {
      const d = DEF(), L = loc();
      const refocus = () => { const n = root.querySelector(`[data-act="tog"][data-k="${k}"]`); if (n) n.focus({ preventScroll: true }); };
      if (k === 'rtp') {
        if (!PC()) return;
        if (d.rtp) uac(() => { SEC.setRtp(W(), M(), false, 'gui'); ctx.changed(); render(); refocus(); }, refocus);
        else { SEC.setRtp(W(), M(), true, 'gui'); ctx.changed(); render(); refocus(); }
        return;
      }
      if (!(k in L)) return;
      if (L[k]) uac(() => { L[k] = false; render(); refocus(); }, refocus);
      else { L[k] = true; render(); refocus(); }
    }
    function rtpOn() { if (!PC()) return; SEC.setRtp(W(), M(), true, 'gui'); ctx.changed(); render(); }
    function checkUpdates() {
      const m = M(); S.upd = { machine: m, phase: 'checking' }; render();
      setTimeout(() => { if (S.upd && S.upd.machine === m) { S.upd.phase = 'done'; if (S.page === 'updates') render(); } }, 2200);
    }
    function historyActions(btn, key) {
      const x = histItems(DEF()).find(i => i.key === key); if (!x) return;
      const items = x.kind === 'quarantined'
        ? [{ label: 'Restore', act: () => restore(x.id) }, { label: 'Remove', act: () => threatDo(x.id, 'remove') }]
        : [{ label: 'Quarantine', act: () => threatDo(x.id, 'quarantine') }, { label: 'Remove', act: () => threatDo(x.id, 'remove') }, { label: 'Allow on device', act: () => threatDo(x.id, 'allow') }];
      openMenu(btn, items);
    }
    function filterMenu(btn) {
      const it = k => ({ label: FILTERS[k], check: S.filter === k, act: () => { S.filter = k; render(); } });
      openMenu(btn, [it('all'), { sep: 1 }, { head: 'Type' }, it('found'), it('quarantined'), it('removed'), it('allowed'), { sep: 1 }, { head: 'Severity' }, it('sev:Severe'), it('sev:High'), it('sev:Medium'), it('sev:Low')]);
    }

    root.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b || !root.contains(b) || b.disabled) return;
      if (S.menu && S.menuAnchor === b) { closeMenu(); return; }
      const a = b.dataset.act, p = b.dataset.p, k = b.dataset.k, id = b.dataset.id;
      if (a !== 'ham' && S.navOpen && !b.closest('.ws-nav')) { S.navOpen = false; renderNav(); }
      switch (a) {
        case 'nav': case 'go': go(p); break;
        case 'back': back(); break;
        case 'ham':
          if (root.classList.contains('compact')) S.navOpen = !S.navOpen; else S.collapsed = !S.collapsed;
          renderNav(); break;
        case 'scan': startScan(k); break;
        case 'scanNow': scanNow(); break;
        case 'cancelScan': cancelScan(); break;
        case 'homeScan': go('virus'); startScan('quick'); break;
        case 'thToggle': if (S.openT.has(id)) S.openT.delete(id); else S.openT.add(id); render(); break;
        case 'thDetails': threatDetails(id); break;
        case 'startActions': startActions(); break;
        case 'rtpOn': rtpOn(); break;
        case 'tog': toggle(k, b); break;
        case 'hToggle': if (S.openH.has(k)) S.openH.delete(k); else S.openH.add(k); render(); break;
        case 'hActions': historyActions(b, k); break;
        case 'filters': filterMenu(b); break;
        case 'clearFilter': S.filter = 'all'; render(); break;
        case 'disallow': if (PC()) { disallowThreat(W(), M(), id, 'gui'); ctx.changed(); render(); } break;
        case 'checkUpd': checkUpdates(); break;
        default: break; // inert links
      }
    });
    root.addEventListener('change', e => {
      const t = e.target;
      if (t.name && t.name.startsWith('ws-ta-') && t.dataset.id) S.choice[t.dataset.id] = t.value;
      else if (t.name === 'ws-so') S.scanOpt = t.value;
    });
    root.addEventListener('pointerdown', e => {
      if (S.menu && !S.menu.contains(e.target) && !(S.menuAnchor && S.menuAnchor.contains(e.target))) closeMenu();
      if (S.navOpen && !e.target.closest('.ws-nav')) { S.navOpen = false; renderNav(); }
    });
    main.addEventListener('scroll', () => closeMenu());
    root.addEventListener('keydown', e => {
      const t = e.target;
      if (e.key === 'Escape') {
        if (S.dlg) { e.preventDefault(); S.dlgCancel(); root.focus({ preventScroll: true }); }
        else if (S.menu) { e.preventDefault(); const a = S.menuAnchor; closeMenu(); if (a && a.isConnected) a.focus(); }
        else if (S.navOpen) { e.preventDefault(); S.navOpen = false; renderNav(); }
        return;
      }
      if (S.dlg) { if (e.key === 'Tab') trapTab(e, S.dlg); return; }
      if (S.menu && S.menu.contains(t)) {
        const items = [...S.menu.querySelectorAll('.ws-mi')], i = items.indexOf(t);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
        else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); items[e.key === 'Home' ? 0 : items.length - 1].focus(); }
        else if (e.key === 'Tab') { e.preventDefault(); closeMenu(); }
        return;
      }
      if (e.key === 'F5') { e.preventDefault(); render(); if (isLookPage(S.page)) look(); return; }
      if ((e.altKey && e.key === 'ArrowLeft') || (e.key === 'Backspace' && !/^(INPUT|TEXTAREA)$/.test(t.tagName))) { e.preventDefault(); back(); return; }
      if (t.classList && t.classList.contains('ws-ni') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const items = [...root.querySelectorAll('.ws-ni')], i = items.indexOf(t);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
        return;
      }
      if (t.classList && t.classList.contains('ws-tile') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); t.click(); return; }
      if (t.classList && t.classList.contains('ws-tile') && /^Arrow/.test(e.key)) {
        e.preventDefault();
        const items = [...root.querySelectorAll('.ws-tile')], i = items.indexOf(t);
        const n = items[i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1)]; if (n) n.focus();
      }
    });
    // narrow windows: the nav pane shrinks to icons (the hamburger opens it over the page)
    const fit = () => {
      const w = root.clientWidth;
      root.classList.toggle('compact', w < 760);
      root.classList.toggle('narrow', w < 520);
      root.classList.toggle('short', root.clientHeight < 360);
      if (w >= 760 && S.navOpen) { S.navOpen = false; renderNav(); }
    };
    if (window.ResizeObserver) new ResizeObserver(fit).observe(root); else addEventListener('resize', fit);

    render(); fit();

    return {
      render,
      closeDialogs() { closeDlg(); closeMenu(); if (S.uac) closeUac(); if (S.navOpen) { S.navOpen = false; renderNav(); } },
      onOpen(arg) {
        if (S.machine !== M()) render();
        let p = null;
        if (arg) { const k = String(arg).toLowerCase().replace(/^windowsdefender:(\/\/)?/, '').replace(/[/\s]+$/, ''); p = ARGS[k] || (PAGES[k] ? k : null); }
        if (p) go(p);
        else { render(); if (isLookPage(S.page)) look(); }
        root.focus({ preventScroll: true });
      },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.winsec = {
    title: 'Windows Security',
    short: 'Windows Security',
    icon: APPICON,
    size: [0.72, 0.82],
    kind: 'System',
    keywords: ['windows security', 'defender', 'microsoft defender', 'antivirus', 'virus', 'scan', 'virus & threat protection', 'firewall & network protection', 'protection history', 'windowsdefender:'],
    desktop: true,
    hidden: false,
    mount,
  };
})();
