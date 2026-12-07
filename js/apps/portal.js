// portal.js: Mochi Security Center. The company's Microsoft Defender XDR portal (https://security.mochi.local),
// rebranded for the tenant "Mochi Co.", drawn inside a Microsoft Edge window. The Exchange admin center's
// Mailboxes and Message trace pages live here too (https://admin.exchange.mochi.local).
// Everything is read from and changed through window.SEC (sec.js), which writes the change log the grader reads.
//
// onOpen(arg) routes:
//   'home' | 'alerts' | 'alerts/<alertId>' | 'devices' | 'devices/<DEVICE-NAME>' | 'submissions' | 'explorer'
//   | 'block' | 'mailboxes' | 'mailboxes/<sam>' | 'trace'
(function () {
  'use strict';
  window.APPS_EXTRA = window.APPS_EXTRA || {};

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const DEF_HOST = 'security.mochi.local', EAC_HOST = 'admin.exchange.mochi.local';
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const WDAY = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');
  const hm = (d, sec) => d.toLocaleTimeString('en-US', sec ? { hour: 'numeric', minute: '2-digit', second: '2-digit' } : { hour: 'numeric', minute: '2-digit' });
  const dt = (t, sec) => { if (!t) return ''; const d = new Date(t); return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} ${hm(d, sec)}`; };
  const dOutlook = t => { const d = new Date(t); return `${WDAY[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${hm(d)}`; };
  const ymd = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
  const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;

  // ---------------- icons (Fluent-style outlines, 20px grid) ----------------
  const I = (() => {
    const s = (d, sw) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="${sw || 1.2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const e = d => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;
    const shield = '<path d="M10 2.5c2.1 1.5 4.3 2.2 6.5 2.3v4.5c0 3.9-2.6 6.4-6.5 8.2-3.9-1.8-6.5-4.3-6.5-8.2V4.8C5.7 4.7 7.9 4 10 2.5z"/>';
    return {
      waffle: `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">${[4, 10, 16].map(y => [4, 10, 16].map(x => `<rect x="${x - 1.5}" y="${y - 1.5}" width="3" height="3" rx=".5"/>`).join('')).join('')}</svg>`,
      home: s('<path d="M3.5 8.6L10 3.5l6.5 5.1v7.4a.8.8 0 01-.8.8h-3.5v-5H7.8v5H4.3a.8.8 0 01-.8-.8z"/>'),
      shield: s(shield),
      shieldAlert: s(shield + '<path d="M10 6.6v4.2M10 13.3v.1"/>'),
      shieldCheck: s(shield + '<path d="M7.2 10l2 2 3.8-4"/>'),
      shieldX: s(shield + '<path d="M7.6 7.4l4.8 4.8"/>'),
      shieldScan: s(shield + '<circle cx="9.5" cy="9.3" r="2.2"/><path d="M11.1 10.9l1.7 1.7"/>'),
      tasks: s('<rect x="4" y="3.5" width="12" height="14" rx="1.5"/><path d="M7.5 3.5v-1h5v1M7 8h6M7 11h6M7 14h3.5"/>'),
      desktop: s('<rect x="2.5" y="3.5" width="15" height="10" rx="1"/><path d="M7.5 16.5h5M10 13.5v3"/>'),
      laptop: s('<rect x="4" y="4.5" width="12" height="8.5" rx="1"/><path d="M2 15.5h16"/>'),
      server: s('<rect x="5.5" y="2.5" width="9" height="15" rx="1"/><path d="M8 6h4M8 8.5h4M10 14.2v.1"/>'),
      mail: s('<rect x="2.5" y="4.5" width="15" height="11" rx="1.5"/><path d="M3 5.5l7 5.2 7-5.2"/>'),
      mailSearch: s('<path d="M17.5 9.5V6A1.5 1.5 0 0016 4.5H4A1.5 1.5 0 002.5 6v8A1.5 1.5 0 004 15.5h5.5"/><path d="M3 5.5l7 5.2 7-5.2"/><circle cx="14.2" cy="14" r="2.3"/><path d="M15.9 15.7l1.8 1.8"/>'),
      mailArrow: s('<path d="M17.5 10V6A1.5 1.5 0 0016 4.5H4A1.5 1.5 0 002.5 6v8A1.5 1.5 0 004 15.5h7"/><path d="M3 5.5l7 5.2 7-5.2M13.5 15.5H18M16 13l2 2.5-2 2.5"/>'),
      exchange: s('<rect x="2.5" y="3.5" width="9" height="13" rx="1.2"/><path d="M8.8 7H5.2v6h3.6M5.2 10h3"/><path d="M11.5 6.5h5a1 1 0 011 1v5a1 1 0 01-1 1h-5"/>'),
      person: s('<circle cx="10" cy="6.5" r="3.2"/><path d="M3.8 17c.4-3.2 3-5.2 6.2-5.2s5.8 2 6.2 5.2"/>'),
      gear: s('<circle cx="10" cy="10" r="2.6"/><path d="M8.6 2.6h2.8l.4 2.1 1.4.8 2-.8 1.4 2.4-1.6 1.4v1.6l1.6 1.4-1.4 2.4-2-.8-1.4.8-.4 2.1H8.6l-.4-2.1-1.4-.8-2 .8-1.4-2.4 1.6-1.4V9.2L3.4 7.8l1.4-2.4 2 .8 1.4-.8z"/>'),
      help: s('<circle cx="10" cy="10" r="7.5"/><path d="M7.9 7.9a2.1 2.1 0 114 .9c-.4.7-1.9 1.1-1.9 2.4M10 13.9v.1"/>'),
      search: s('<circle cx="8.5" cy="8.5" r="5"/><path d="M12.2 12.2l5 5"/>'),
      chevD: s('<path d="M5.5 7.8L10 12.3l4.5-4.5"/>'),
      chevU: s('<path d="M5.5 12.2L10 7.7l4.5 4.5"/>'),
      chevR: s('<path d="M7.8 5.5l4.5 4.5-4.5 4.5"/>'),
      menu: s('<path d="M3 5.5h14M3 10h14M3 14.5h14"/>'),
      close: s('<path d="M5 5l10 10M15 5L5 15"/>'),
      tick: s('<path d="M4.5 10.5l3.5 3.5 7.5-8"/>', 1.5),
      ck: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.6 6.3l2.2 2.2 4.6-4.9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      add: s('<path d="M10 4v12M4 10h12"/>'),
      del: s('<path d="M4 5.5h12M8 5.5V4h4v1.5M5.5 5.5l.8 11h7.4l.8-11M8.5 8.5v5M11.5 8.5v5"/>'),
      refresh: s('<path d="M15.8 10a5.8 5.8 0 11-1.7-4.1M15.8 3.6v3.3h-3.3"/>'),
      exportI: s('<path d="M10 3v9.5M6.5 6.5L10 3l3.5 3.5M4 12.5V16h12v-3.5"/>'),
      columns: s('<rect x="3" y="3.5" width="14" height="13" rx="1"/><path d="M7.7 3.5v13M12.3 3.5v13"/>'),
      more: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4.5" cy="10" r="1.3"/><circle cx="10" cy="10" r="1.3"/><circle cx="15.5" cy="10" r="1.3"/></svg>',
      attach: s('<path d="M14.8 9.6l-5.2 5.2a3.1 3.1 0 01-4.4-4.4l6.2-6.2a2.1 2.1 0 013 3l-6.1 6.1a1 1 0 01-1.5-1.5l5.2-5.2"/>'),
      link: s('<path d="M8.6 11.4a3 3 0 004.2 0l2.6-2.6a3 3 0 00-4.2-4.2l-.9.9M11.4 8.6a3 3 0 00-4.2 0l-2.6 2.6a3 3 0 004.2 4.2l.9-.9"/>'),
      warn: s('<path d="M10 3.2L2.6 16.3h14.8z"/><path d="M10 8.2v4M10 14.3v.1"/>'),
      info: s('<circle cx="10" cy="10" r="7.5"/><path d="M10 9.2v4.8M10 6.6v.1"/>'),
      okc: s('<circle cx="10" cy="10" r="7.5"/><path d="M6.8 10.2l2.2 2.2 4.2-4.4"/>'),
      errc: s('<circle cx="10" cy="10" r="7.5"/><path d="M7.5 7.5l5 5M12.5 7.5l-5 5"/>'),
      isolate: s('<path d="M2.5 17.5l3.2-3.2M17.5 2.5l-3.2 3.2M6.9 9.3L5 11.2a2.6 2.6 0 003.7 3.7l1.9-1.9M13.1 10.7l1.9-1.9a2.6 2.6 0 00-3.7-3.7L9.4 7M8 8l4 4"/>'),
      plug: s('<path d="M2.5 17.5l3-3M17.5 2.5l-3 3M7 8.5L5.2 10.3a3.2 3.2 0 004.5 4.5l1.8-1.8zM13 11.5l1.8-1.8a3.2 3.2 0 00-4.5-4.5L8.5 7z"/>'),
      box: s('<path d="M3 6.5L10 3l7 3.5v7L10 17l-7-3.5z"/><path d="M3 6.5l7 3.5 7-3.5M10 10v7"/>'),
      terminal: s('<rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><path d="M5.5 8l2.5 2-2.5 2M10 12.5h4"/>'),
      ext: s('<path d="M11.5 3.5h5v5M16.5 3.5l-7 7M14.5 11.5v4a1 1 0 01-1 1h-9a1 1 0 01-1-1v-9a1 1 0 011-1h4"/>'),
      bulb: s('<path d="M7.5 14.5h5M8 17h4M10 2.5a5 5 0 00-3 9c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2a5 5 0 00-3-9z"/>'),
      flag: s('<path d="M4.5 17.5v-14M4.5 3.5h10l-2 3.5 2 3.5h-10"/>'),
      bolt: s('<path d="M11 2.5L4.5 11h5l-1 6.5L15.5 9h-5z"/>'),
      doc: s('<path d="M5 2.5h6.5L15 6v11a.5.5 0 01-.5.5h-9.5A.5.5 0 014.5 17V3a.5.5 0 01.5-.5z"/><path d="M11.5 2.5V6H15M7.5 10h5M7.5 13h5"/>'),
      copy: s('<rect x="6.5" y="6.5" width="10" height="10" rx="1.5"/><path d="M13.5 6.5v-2a1 1 0 00-1-1h-8a1 1 0 00-1 1v8a1 1 0 001 1h2"/>'),
      clock: s('<circle cx="10" cy="10" r="7.5"/><path d="M10 5.5V10l3 2"/>'),
      arrowUp: s('<path d="M10 15.5v-11M5.5 9L10 4.5 14.5 9"/>'),
      arrowDown: s('<path d="M10 4.5v11M5.5 11l4.5 4.5 4.5-4.5"/>'),
      // Edge toolbar
      eBack: e('<path d="M13 8H3m4-4L3 8l4 4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>'),
      eFwd: e('<path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>'),
      eReload: e('<path d="M13 8a5 5 0 11-1.5-3.6M13 2.5v2.8h-2.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>'),
      eHome: e('<path d="M2.5 7.5L8 3l5.5 4.5M4 6.5V13h3V9.5h2V13h3V6.5" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/>'),
      eLock: e('<rect x="3.5" y="7" width="9" height="6.5" rx="1.2" fill="none" stroke="currentColor"/><path d="M5.5 7V5.2a2.5 2.5 0 015 0V7" fill="none" stroke="currentColor"/>'),
      eStar: e('<path d="M8 2.2l1.7 3.6 3.9.5-2.9 2.7.8 3.9L8 11l-3.5 1.9.8-3.9-2.9-2.7 3.9-.5z" fill="none" stroke="currentColor" stroke-linejoin="round"/>'),
    };
  })();

  // ---------------- small view helpers ----------------
  const SEV = { High: 3, Medium: 2, Low: 1, Informational: 0 };
  const RISK = { High: 3, Medium: 2, Low: 1, Informational: 0, 'No known risks': -1 };
  const VERDICT = { phish: 'Phishing', clean: 'No threats found', spam: 'Spam' };
  const CAT = { CommandAndControl: 'Command and control', InitialAccess: 'Initial access', CredentialAccess: 'Credential access', LateralMovement: 'Lateral movement', SuspiciousActivity: 'Suspicious activity' };
  const catName = c => CAT[c] || c || '';
  const detSrc = a => /^(Execution|Malware)$/i.test(a.category) ? 'Antivirus' : 'EDR';
  const bars = (level, cls) => `<span class="msc-bars msc-bars-${cls}" aria-hidden="true">${[1, 2, 3].map(i => `<i${i <= level ? ' class="on"' : ''}></i>`).join('')}</span>`;
  const sevHtml = s => s ? `<span class="msc-sevw">${bars(SEV[s] || 0, lc(s))}<span>${esc(s)}</span></span>` : '';
  const riskHtml = r => !r || r === 'No known risks' ? '<span class="msc-mut">No known risks</span>' : `<span class="msc-sevw">${bars(RISK[r] || 0, lc(r))}<span>${esc(r)}</span></span>`;
  const expHtml = x => x ? `<span class="msc-sevw">${bars(RISK[x] || 0, 'exp-' + lc(x))}<span>${esc(x)}</span></span>` : '';
  const tagsHtml = tags => (tags || []).map(t => `<span class="msc-tag">${esc(t)}</span>`).join('');
  const AVC = ['#0f6cbd', '#c239b3', '#8764b8', '#038387', '#ca5010', '#4f6bed', '#986f0b', '#0b6a0b', '#c50f1f', '#5c2e91'];
  const avColor = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVC[h % AVC.length]; };
  const initials = s => { const p = String(s || '?').split('@')[0].replace(/[^A-Za-z0-9 ._-]/g, '').split(/[\s._-]+/).filter(Boolean); return (((p[0] || '?')[0] || '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); };
  const avatar = (name, size) => `<span class="msc-av${size ? ' msc-av-' + size : ''}" style="background:${avColor(name)}" aria-hidden="true">${esc(initials(name))}</span>`;
  const mbar = (kind, html, dismiss) => `<div class="msc-mb msc-mb-${kind}" role="status">${I[{ success: 'okc', warning: 'warn', error: 'errc', info: 'info' }[kind] || 'info']}<div class="msc-mbt">${html}</div>${dismiss ? `<button class="msc-ib msc-ib-s" data-act="${dismiss}" aria-label="Dismiss" title="Dismiss">${I.close}</button>` : ''}</div>`;
  const cbtn = (act, label, icon, o = {}) => `<button class="msc-cbtn${o.cls ? ' ' + o.cls : ''}" data-act="${act}"${o.arg != null ? ` data-arg="${esc(o.arg)}"` : ''}${o.dis ? ' disabled' : ''}${o.menu ? ' aria-haspopup="menu" aria-expanded="false"' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}>${icon ? I[icon] : ''}${label ? `<span>${esc(label)}</span>` : ''}${o.menu ? `<span class="msc-cchev">${I.chevD}</span>` : ''}</button>`;
  const kv = rows => `<dl class="msc-kv">${rows.filter(Boolean).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v === '' || v == null ? '<span class="msc-mut">-</span>' : v}</dd>`).join('')}</dl>`;
  const reEmail = /^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i, reDom = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

  // ---------------- routes + navigation ----------------
  const SUBTABS = [['email', 'Emails', 'email'], ['attach', 'Email attachments', 'emailAttachment'], ['url', 'URLs', 'url'], ['file', 'Files', 'file'], ['user', 'User reported', 'user']];
  const BLOCKTABS = [['dom', 'Domains & addresses', 'Sender'], ['spoof', 'Spoofed senders', 'SpoofItem'], ['url', 'URLs', 'Url'], ['file', 'Files', 'FileHash']];
  const DEVACT = {
    restrict: { title: 'Restrict app execution', icon: 'shieldX', text: 'Restricting app execution lets only applications signed by Microsoft run on the device. The person using it gets a notification. You can remove the restriction at any time.' },
    scan: { title: 'Run antivirus scan', icon: 'shieldScan', text: 'Run a Microsoft Defender Antivirus scan on this device. A quick scan checks the places where malware usually hides; a full scan checks every file.', scan: true },
    collect: { title: 'Collect investigation package', icon: 'box', text: 'Collect an investigation package from this device: autoruns, installed programs, network connections, prefetch files, processes, scheduled tasks, security event logs, services and more. When it\'s ready, download it from the Action center.' },
    live: { title: 'Initiate Live Response Session', icon: 'terminal', text: 'Start a remote shell connection to this device so you can investigate it, collect files and run scripts.', noComment: true },
    air: { title: 'Initiate Automated Investigation', icon: 'shieldScan', text: 'Start an automated investigation on this device. Microsoft Defender for Endpoint looks for related evidence and suggests remediation actions in the Action center.' },
  };

  function mount(el, ctx) {
    const SEC = window.SEC, AD = window.AD;
    const W = () => { const w = ctx.world(); if (w && !w.sec && SEC.ensure) SEC.ensure(w); return w; };
    const t0 = Date.now();
    const S = {
      r: '', a: '', back: [], fwd: [], bar: null,
      navc: false, navx: false, navOpen: {}, grpClosed: {},
      sel: {}, sort: {}, hid: {}, rowf: {}, q: {}, f: {}, tbl: {},
      pv: { 'ex.start': ymd(t0 - 6 * DAY), 'ex.end': ymd(t0), 'tr.range': '2' },
      exTab: 'all', exRan: null, trRan: null,
      subTab: 'user', blockTab: 'dom', devTab: 'overview',
      flys: [], fseq: 0,
    };

    const ROUTES = {
      home: { site: 'def', nav: 'home', path: () => '/homepage', title: 'Home' },
      alerts: { site: 'def', nav: 'alerts', path: () => '/alerts', title: 'Alerts' },
      alert: { site: 'def', nav: 'alerts', path: a => '/alerts/' + encodeURIComponent(a), title: 'Alert' },
      devices: { site: 'def', nav: 'devices', path: () => '/machines', title: 'Device inventory' },
      device: { site: 'def', nav: 'devices', path: a => '/machines/' + encodeURIComponent(lc(a)) + '/overview', title: 'Device' },
      submissions: { site: 'def', nav: 'submissions', path: () => '/reportsubmission?viewid=' + (SUBTABS.find(t => t[0] === S.subTab) || SUBTABS[4])[2], title: 'Submissions' },
      explorer: { site: 'def', nav: 'explorer', path: () => '/threatexplorer', title: 'Explorer' },
      block: { site: 'def', nav: 'block', path: () => '/tenantAllowBlockList?viewid=' + (BLOCKTABS.find(t => t[0] === S.blockTab) || BLOCKTABS[0])[2], title: 'Tenant Allow/Block Lists' },
      mailboxes: { site: 'eac', nav: 'mailboxes', path: () => '/#/mailboxes', title: 'Mailboxes' },
      trace: { site: 'eac', nav: 'trace', path: () => '/#/messagetrace', title: 'Message trace' },
      hunt: { site: 'def', nav: 'hunt', path: () => '/v2/advanced-hunting', title: 'Advanced hunting' }, // its own app: js/apps/hunt.js
    };
    const urlOf = (r, a) => { const R = ROUTES[r] || ROUTES.home; return `https://${R.site === 'eac' ? EAC_HOST : DEF_HOST}${R.path(a || '')}`; };
    const NAV = {
      def: [
        { id: 'home', label: 'Home', icon: 'home', go: 'home' },
        { group: 'Investigation & response', items: [
          { id: 'ia', label: 'Incidents & alerts', icon: 'shieldAlert', kids: [{ label: 'Alerts', go: 'alerts' }] },
          { id: 'as', label: 'Actions & submissions', icon: 'tasks', kids: [{ label: 'Submissions', go: 'submissions' }] },
          { id: 'hu', label: 'Hunting', icon: 'shieldScan', kids: [{ label: 'Advanced hunting', go: 'hunt' }] },
        ] },
        { group: 'Assets', items: [{ id: 'dv', label: 'Devices', icon: 'desktop', go: 'devices' }] },
        { group: 'Email & collaboration', items: [
          { id: 'ex', label: 'Explorer', icon: 'mailSearch', go: 'explorer' },
          { id: 'mt', label: 'Exchange message trace', icon: 'mailArrow', go: 'trace', ext: true },
          { id: 'pr', label: 'Policies & rules', icon: 'shieldCheck', kids: [{ label: 'Tenant Allow/Block Lists', go: 'block' }] },
        ] },
        { id: 'eac', label: 'Exchange admin center', icon: 'exchange', go: 'mailboxes', ext: true },
      ],
      eac: [
        { id: 'rc', label: 'Recipients', icon: 'person', kids: [{ label: 'Mailboxes', go: 'mailboxes' }] },
        { id: 'mf', label: 'Mail flow', icon: 'mailArrow', kids: [{ label: 'Message trace', go: 'trace' }] },
        { id: 'md', label: 'Microsoft Defender', icon: 'shield', go: 'home', ext: true },
      ],
    };

    el.innerHTML = `<div class="msc" tabindex="-1">
      <div class="msc-edge">
        <button data-act="eback" aria-label="Back" title="Back (Alt+Left arrow)">${I.eBack}</button>
        <button data-act="efwd" aria-label="Forward" title="Forward (Alt+Right arrow)">${I.eFwd}</button>
        <button data-act="ereload" aria-label="Refresh" title="Refresh (F5)">${I.eReload}</button>
        <button data-act="ehome" aria-label="Home" title="Home">${I.eHome}</button>
        <div class="msc-addr"><span class="msc-lock" title="Connection is secure">${I.eLock}</span><span class="msc-url"></span><span class="msc-star" title="Add this page to favorites">${I.eStar}</span></div>
        <button aria-label="Settings and more" title="Settings and more (Alt+F)">${I.more}</button>
      </div>
      <div class="msc-view">
        <header class="msc-top"></header>
        <div class="msc-body"><nav class="msc-nav" aria-label="Navigation"></nav><main class="msc-main"></main></div>
        <div class="msc-flyhost"></div>
        <div class="msc-sb" hidden></div>
      </div>
    </div>`;
    const root = el.querySelector('.msc'), topEl = root.querySelector('.msc-top'), navEl = root.querySelector('.msc-nav'),
      main = root.querySelector('.msc-main'), host = root.querySelector('.msc-flyhost'), sb = root.querySelector('.msc-sb'), urlEl = root.querySelector('.msc-url');

    // ---------------- lookups ----------------
    const person = (w, sam) => { const u = sam && AD.user(w, sam); return u ? (u.display || u.name) : (sam || ''); };
    const alertById = (w, id) => w.portal.alerts.find(a => a.id === id) || null;
    const alertsOf = (w, d) => w.portal.alerts.filter(a => lc(a.device) === lc(d.name));
    const usersOf = (w, d) => { const s = Object.keys(SEC.HOME_PC).filter(k => SEC.HOME_PC[k] === d.name && AD.user(w, k)); if (d.user && !s.includes(d.user)) s.unshift(d.user); return s; };
    const mailboxSams = w => Object.keys(SEC.HOME_PC).filter(s => AD.user(w, s));
    const invState = (w, a) => { if (a.status === 'Resolved') return 'Remediated'; const d = a.device && SEC.device(w, a.device); return d && d.isolated ? 'Partially remediated' : 'Pending approval'; };
    const lastLog = (w, id, ops) => { for (let i = w.log.length - 1; i >= 0; i--) { const e = w.log[i]; if (e.id === id && ops.includes(e.op)) return e; } return null; };
    const fwdOf = f => S.flys.find(x => x === f);

    // ---------------- generic table (checkbox column, sortable headers, hide/show columns) ----------------
    function tbl(T) {
      if (!S.hid[T.id]) S.hid[T.id] = new Set(T.cols.filter(c => c.hide).map(c => c.k));
      const hid = S.hid[T.id], cols = T.cols.filter(c => !hid.has(c.k));
      let rows = T.rows.slice();
      const q = lc(S.q[T.id] || '').trim();
      if (q) rows = rows.filter(r => T.cols.some(c => lc(c.s ? c.s(r) : c.v(r)).includes(q)));
      const so = S.sort[T.id] || T.sort;
      const sc = so && T.cols.find(c => c.k === so.k);
      if (sc) rows.sort((a, b) => { const x = sc.v(a), y = sc.v(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'en', { numeric: true })) * so.dir; });
      const keys = rows.map(T.key);
      const sel = S.sel[T.id] = new Set([...(S.sel[T.id] || [])].filter(k => keys.includes(k)));
      S.tbl[T.id] = { keys, open: T.open, del: T.del, check: T.check, cols: T.cols, n: keys.length };
      const fk = keys.includes(S.rowf[T.id]) ? S.rowf[T.id] : keys[0];
      const all = keys.length > 0 && keys.every(k => sel.has(k)), some = keys.some(k => sel.has(k));
      const head = `<tr>${T.check ? `<th class="msc-ckc" data-act="ckall" data-arg="${T.id}"><span class="msc-cb${all ? ' on' : some ? ' mix' : ''}" role="checkbox" tabindex="0" aria-checked="${all ? 'true' : some ? 'mixed' : 'false'}" aria-label="Select all">${I.ck}</span></th>` : ''}${cols.map(c => `<th${c.w ? ` style="width:${c.w}px"` : ''}${so && so.k === c.k ? ` aria-sort="${so.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button class="msc-th" data-act="sort" data-arg="${T.id}|${c.k}">${esc(c.label)}${so && so.k === c.k ? (so.dir > 0 ? I.arrowUp : I.arrowDown) : ''}</button></th>`).join('')}</tr>`;
      const body = rows.length ? rows.map((r, i) => {
        const k = keys[i], on = sel.has(k);
        return `<tr class="msc-tr${on ? ' sel' : ''}${T.rowCls ? ' ' + T.rowCls(r) : ''}" data-tr="${T.id}" data-k="${esc(k)}" data-fk="r|${T.id}|${esc(k)}" tabindex="${k === fk ? 0 : -1}" aria-selected="${on}">${T.check ? `<td class="msc-ckc" data-act="ck" data-arg="${T.id}"><span class="msc-cb${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" aria-label="Select row">${I.ck}</span></td>` : ''}${cols.map(c => `<td${c.cls ? ` class="${c.cls}"` : ''}>${c.html ? c.html(r) : esc(c.v(r))}</td>`).join('')}</tr>`;
      }).join('') : `<tr><td class="msc-empty" colspan="${cols.length + (T.check ? 1 : 0)}">${esc(T.empty || 'No items to display')}</td></tr>`;
      return `<div class="msc-tw"><table class="msc-tbl" role="grid" aria-label="${esc(T.label || '')}"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
    }
    // command bar: page buttons on the left; item count, search and "Customize columns" on the right
    function cmdbar(left, tid, o = {}) {
      const t = S.tbl[tid] || { n: 0 }, ns = (S.sel[tid] || new Set()).size;
      const right = tid ? `<span class="msc-cnt">${ns ? `${ns} selected` : plural(t.n, o.unit || 'item', o.units)}</span>` +
        (o.search !== false ? `<div class="msc-sbox">${I.search}<input data-pv="q|${tid}" data-q="${tid}" placeholder="${esc(o.ph || 'Search')}" aria-label="${esc(o.ph || 'Search')}" value="${esc(S.pv['q|' + tid] ?? S.q[tid] ?? '')}"></div>` : '') +
        `<button class="msc-cbtn" data-act="cols" data-arg="${tid}">${I.columns}<span>Customize columns</span></button>` : '';
      return `<div class="msc-cmd" role="toolbar">${left}<span class="msc-sp"></span>${right}</div>`;
    }
    const FILTERS = {
      alerts: [{ k: 'status', label: 'Status', opts: ['New', 'In progress', 'Resolved'] }, { k: 'sev', label: 'Severity', opts: ['High', 'Medium', 'Low', 'Informational'] }],
      devices: [{ k: 'risk', label: 'Risk level', opts: ['High', 'Medium', 'Low', 'No known risks'] }, { k: 'os', label: 'OS platform', opts: ['Windows 11', 'Windows Server 2025'] }],
      submissions: [{ k: 'result', label: 'Result', opts: ['Not reviewed', 'Phishing', 'No threats found', 'Spam'] }],
    };
    function filtRow(page) {
      const F = FILTERS[page]; if (!F) return '';
      const cur = S.f[page] || {};
      return `<div class="msc-filt"><span class="msc-fl">Filters:</span>${F.map(f => `<button class="msc-chip${cur[f.k] ? ' on' : ''}" data-act="fmenu" data-arg="${page}|${f.k}" aria-haspopup="menu" aria-expanded="false">${esc(f.label)}: <b>${esc(cur[f.k] || 'Any')}</b>${I.chevD}</button>`).join('')}${Object.values(cur).some(Boolean) ? `<button class="msc-lnkb" data-act="freset" data-arg="${page}">Reset filters</button>` : ''}</div>`;
    }
    const fget = (page, k) => (S.f[page] || {})[k] || '';
    const tabs = (list, cur, act) => `<div class="msc-tabs" role="tablist">${list.map(([k, l]) => `<button role="tab" class="msc-tab${k === cur ? ' on' : ''}" aria-selected="${k === cur}" data-act="${act}" data-arg="${k}">${esc(l)}</button>`).join('')}</div>`;
    const crumb = (items) => `<nav class="msc-crumb" aria-label="Breadcrumb">${items.map(([l, g], i) => g ? `<button class="msc-lnkb" data-go="${esc(g)}" data-href="${esc(urlOf(...g.split('/')))}">${esc(l)}</button>${I.chevR}` : `<span aria-current="page">${esc(l)}</span>`).join('')}</nav>`;
    const pageBar = () => S.bar ? mbar(S.bar.kind, esc(S.bar.text), 'bardismiss') : '';

    // ================================================================
    // PAGES
    // ================================================================
    function pgHome(w) {
      const P = w.portal;
      const act = P.alerts.filter(a => a.status !== 'Resolved');
      const sevs = ['High', 'Medium', 'Low', 'Informational'].map(s => [s, act.filter(a => a.severity === s).length]).filter(x => x[1]);
      const risky = P.devices.filter(d => d.risk && d.risk !== 'No known risks').sort((a, b) => (RISK[b.risk] || 0) - (RISK[a.risk] || 0));
      const iso = P.devices.filter(d => d.isolated);
      const waiting = P.msgs.filter(m => m.reported && !m.verdict).sort((a, b) => b.reported.t - a.reported.t);
      const card = (cls, title, icon, body, foot) => `<section class="msc-card ${cls}"><h2 class="msc-ct">${I[icon]}<span>${esc(title)}</span></h2>${body}${foot ? `<div class="msc-cfoot">${foot}</div>` : ''}</section>`;
      const big = (n, lbl) => `<div class="msc-big"><b>${n}</b><span>${esc(lbl)}</span></div>`;
      const glink = (g, l) => `<button class="msc-lnkb" data-go="${esc(g)}" data-href="${esc(urlOf(...g.split('/')))}">${esc(l)}</button>`;
      const cAlerts = card('msc-c-alerts', 'Active alerts', 'shieldAlert',
        big(act.length, act.length === 1 ? 'active alert' : 'active alerts') +
        (act.length ? `<div class="msc-sbar">${sevs.map(([s, n]) => `<i class="msc-bg-${lc(s)}" style="flex:${n}" title="${esc(s)}: ${n}"></i>`).join('')}</div><div class="msc-legend">${sevs.map(([s, n]) => `<span><i class="msc-bg-${lc(s)}"></i>${esc(s)} ${n}</span>`).join('')}</div>
          <ul class="msc-clist">${act.slice().sort((a, b) => (SEV[b.severity] - SEV[a.severity]) || b.t - a.t).slice(0, 3).map(a => `<li><button class="msc-lnkb" data-go="alert/${esc(a.id)}" data-href="${esc(urlOf('alert', a.id))}">${esc(a.title)}</button><span>${sevHtml(a.severity)} · ${esc(a.device)}</span></li>`).join('')}</ul>`
          : '<p class="msc-mut">No active alerts. Nice and quiet.</p>'),
        glink('alerts', 'View all alerts'));
      const cDev = card('msc-c-dev', 'Devices at risk', 'desktop',
        big(risky.length, risky.length === 1 ? 'device at risk' : 'devices at risk') +
        (risky.length ? `<ul class="msc-clist">${risky.slice(0, 4).map(d => `<li><button class="msc-lnkb" data-go="device/${esc(d.name)}" data-href="${esc(urlOf('device', d.name))}">${esc(d.name)}</button><span>${riskHtml(d.risk)}${d.isolated ? ' · <span class="msc-tag msc-tag-w">Isolated</span>' : ''}</span></li>`).join('')}</ul>` : '<p class="msc-mut">No devices have known risks.</p>') +
        `<p class="msc-small">${plural(P.devices.length, 'onboarded device')} · ${plural(iso.length, 'isolated device')}</p>`,
        glink('devices', 'View device inventory'));
      const cRep = card('msc-c-rep', 'Reported messages waiting for review', 'flag',
        big(waiting.length, waiting.length === 1 ? 'message to review' : 'messages to review') +
        (waiting.length ? `<ul class="msc-clist">${waiting.slice(0, 4).map(m => `<li><span class="msc-ell">${esc(m.subject)}</span><span>Reported by ${esc(person(w, m.reported.by))}</span></li>`).join('')}</ul>` : '<p class="msc-mut">You\'re all caught up.</p>'),
        glink('submissions', 'Go to Submissions'));
      const cScore = card('msc-c-score', 'Microsoft Secure Score', 'shieldCheck',
        `<div class="msc-score"><b>61%</b><span>Secure Score: 61.38%<br>245.52/400 points achieved</span></div><div class="msc-pbar"><i style="width:61.38%"></i></div>
        ${kv([['Identity', '72.40%'], ['Device', '58.13%'], ['Apps', '55.00%'], ['Data', '64.29%']])}`, '');
      const qa = [['submissions', 'flag', 'Review user-reported messages'], ['explorer', 'mailSearch', 'Find and remove emails in Explorer'], ['block', 'shieldX', 'Block a sender or domain'],
        ['mailboxes', 'exchange', 'Check a mailbox\'s inbox rules'], ['devices', 'desktop', 'Isolate a device'], ['alerts', 'shieldAlert', 'Manage alerts']];
      const cQa = card('msc-c-qa', 'Quick actions', 'bolt', `<ul class="msc-qa">${qa.map(([g, ic, l]) => `<li><button data-go="${g}" data-href="${esc(urlOf(g))}">${I[ic]}<span>${esc(l)}</span>${I.chevR}</button></li>`).join('')}</ul>`, '');
      return `<div class="msc-pg msc-home"><div class="msc-ph"><h1>Home</h1><span class="msc-tenant">Mochi Co.</span></div>${pageBar()}<div class="msc-cards">${cAlerts}${cDev}${cRep}${cScore}${cQa}</div></div>`;
    }

    function pgAlerts(w) {
      const rows = w.portal.alerts.filter(a => (!fget('alerts', 'status') || a.status === fget('alerts', 'status')) && (!fget('alerts', 'sev') || a.severity === fget('alerts', 'sev')));
      const t = tbl({ id: 'alerts', label: 'Alerts', rows, key: a => a.id, check: true, open: id => go('alert', id), sort: { k: 'first', dir: -1 }, empty: 'No alerts match these filters.', cols: [
        { k: 'title', label: 'Alert name', w: 300, v: a => a.title, html: a => `<span class="msc-lnk" role="link" data-href="${esc(urlOf('alert', a.id))}">${esc(a.title)}</span>` },
        { k: 'tags', label: 'Tags', v: a => (a.tags || []).join(' '), html: a => tagsHtml(a.tags) },
        { k: 'sev', label: 'Severity', v: a => SEV[a.severity] ?? 0, s: a => a.severity, html: a => sevHtml(a.severity) },
        { k: 'inv', label: 'Investigation state', v: a => invState(w, a) },
        { k: 'status', label: 'Status', v: a => a.status },
        { k: 'cat', label: 'Category', v: a => catName(a.category) },
        { k: 'src', label: 'Detection source', v: a => detSrc(a) },
        { k: 'assets', label: 'Impacted assets', v: a => `${a.device} ${a.user}`, html: a => `${a.device ? `<span class="msc-asset">${I.desktop}${esc(a.device)}</span>` : ''}${a.user ? `<span class="msc-asset">${I.person}${esc(a.user)}</span>` : ''}` },
        { k: 'first', label: 'First activity', v: a => a.t, s: a => dt(a.t), html: a => esc(dt(a.t)) },
        { k: 'svc', label: 'Service sources', hide: true, v: () => 'Microsoft Defender for Endpoint' },
        { k: 'id', label: 'Alert ID', hide: true, v: a => a.id },
      ] });
      const ns = (S.sel.alerts || new Set()).size;
      return `<div class="msc-pg"><div class="msc-ph"><h1>Alerts</h1></div>${pageBar()}
        ${cmdbar(cbtn('manage', ns > 1 ? `Manage alerts` : 'Manage alert', 'tasks', { arg: 'sel', dis: !ns }) + cbtn('refresh', 'Refresh', 'refresh'), 'alerts', { ph: 'Search for name or ID' })}
        ${filtRow('alerts')}${t}</div>`;
    }

    function pgAlert(w) {
      const a = alertById(w, S.a);
      if (!a) return notFound('This alert doesn\'t exist anymore.', 'alerts', 'Go to Alerts');
      const d = a.device && SEC.device(w, a.device);
      const story = (a.story || []).map(line => { const m = /^(.+?)\s{2,}(.*)$/.exec(line); return m && /\d:\d\d/.test(m[1]) ? { time: m[1], text: m[2] } : { time: '', text: line }; });
      return `<div class="msc-pg">${crumb([['Alerts', 'alerts'], [a.title]])}
        <div class="msc-eh"><span class="msc-ehi msc-ehi-${lc(a.severity)}">${I.shieldAlert}</span><div class="msc-ehx"><h1>${esc(a.title)}</h1>
          <div class="msc-chips"><span class="msc-pill msc-pill-${lc(a.severity)}">${esc(a.severity)}</span><span class="msc-pill">${esc(a.status)}</span><span class="msc-pill">${esc(catName(a.category))}</span><span class="msc-pill">Detection source: ${esc(detSrc(a))}</span></div></div></div>
        ${pageBar()}
        <div class="msc-cmd" role="toolbar">${cbtn('manage', 'Manage alert', 'tasks', { arg: a.id })}${d ? cbtn('godev', 'Open device page', 'desktop', { arg: d.name }) : ''}${cbtn('refresh', 'Refresh', 'refresh')}</div>
        <div class="msc-g2 msc-g2-r">
          <section class="msc-card"><h2 class="msc-ct">${I.clock}<span>Alert story</span></h2>
            ${story.length ? `<ol class="msc-tl">${story.map(s => `<li><span class="msc-tlt">${esc(s.time)}</span><span class="msc-tlx">${esc(s.text)}</span></li>`).join('')}</ol>` : '<p class="msc-mut">No story was recorded for this alert.</p>'}
          </section>
          <div class="msc-col">
            <section class="msc-card"><h2 class="msc-ct">${I.tasks}<span>Alert state</span></h2>
              ${kv([['Status', esc(a.status)], ['Classification', 'Not set'], ['Assigned to', 'Unassigned']])}
              <div class="msc-cfoot"><button class="msc-btn" data-act="manage" data-arg="${esc(a.id)}">Manage alert</button></div></section>
            <section class="msc-card"><h2 class="msc-ct">${I.info}<span>Alert details</span></h2>
              ${kv([['Category', esc(catName(a.category))], ['Detection source', esc(detSrc(a))], ['Service source', 'Microsoft Defender for Endpoint'], ['First activity', esc(dt(a.t, true))],['Generated on', esc(dt(a.t, true))], ['Alert ID', `<span class="msc-mono">${esc(a.id)}</span>`]])}</section>
            <section class="msc-card"><h2 class="msc-ct">${I.desktop}<span>Impacted assets</span></h2>
              ${d ? `<div class="msc-asrow">${I.desktop}<div><button class="msc-lnkb" data-go="device/${esc(d.name)}" data-href="${esc(urlOf('device', d.name))}">${esc(d.name)}</button><span class="msc-small">${riskHtml(d.risk)} · ${esc(d.os)}${d.isolated ? ' · <span class="msc-tag msc-tag-w">Isolated</span>' : ''}</span></div></div>` : ''}
              ${a.user ? `<div class="msc-asrow">${I.person}<div><b>${esc(person(w, a.user))}</b><span class="msc-small">${esc(a.user)}@mochi.local</span></div></div>` : ''}</section>
          </div>
        </div></div>`;
    }

    function devIcon(d) { return /Server/.test(d.os) ? I.server : (d.tags || []).includes('Laptop') ? I.laptop : I.desktop; }
    function pgDevices(w) {
      const tab = S.devListTab || 'comp';
      const rows = tab !== 'comp' ? [] : w.portal.devices.filter(d => (!fget('devices', 'risk') || (d.risk || 'No known risks') === fget('devices', 'risk')) && (!fget('devices', 'os') || d.os === fget('devices', 'os')));
      const t = tbl({ id: 'devices', label: 'Devices', rows, key: d => d.name, check: true, open: n => go('device', n), sort: { k: 'risk', dir: -1 }, empty: tab === 'comp' ? 'No devices match these filters.' : 'No devices found.', cols: [
        { k: 'name', label: 'Device name', w: 190, v: d => d.name, html: d => `<span class="msc-dn">${devIcon(d)}<span class="msc-lnk" role="link" data-href="${esc(urlOf('device', d.name))}">${esc(d.name)}</span></span>` },
        { k: 'domain', label: 'Domain', v: () => 'mochi.local' },
        { k: 'risk', label: 'Risk level', v: d => RISK[d.risk || 'No known risks'], s: d => d.risk, html: d => riskHtml(d.risk) },
        { k: 'exp', label: 'Exposure level', v: d => RISK[d.exposure] ?? 0, s: d => d.exposure, html: d => expHtml(d.exposure) },
        { k: 'os', label: 'OS platform', v: d => d.os },
        { k: 'health', label: 'Health state', v: d => d.health || 'Active' },
        { k: 'onb', label: 'Onboarding status', v: () => 'Onboarded' },
        { k: 'seen', label: 'Last device update', v: d => d.lastSeen, s: d => dt(d.lastSeen), html: d => esc(dt(d.lastSeen)) },
        { k: 'tags', label: 'Tags', v: d => (d.tags || []).join(' '), html: d => tagsHtml(d.tags) },
        { k: 'ip', label: 'IP address', hide: true, v: d => d.ip },
        { k: 'users', label: 'Logged on users', hide: true, v: d => usersOf(w, d).join(', ') },
      ] });
      return `<div class="msc-pg"><div class="msc-ph"><h1>Device inventory</h1></div>${pageBar()}
        ${tabs([['comp', 'Computers & Mobile'], ['net', 'Network devices'], ['iot', 'IoT devices']], tab, 'devlisttab')}
        ${cmdbar(cbtn('refresh', 'Refresh', 'refresh'), 'devices', { ph: 'Search device name', unit: 'device' })}${tab === 'comp' ? filtRow('devices') : ''}${t}</div>`;
    }

    function devTimeline(w, d) {
      const ev = [];
      for (const a of alertsOf(w, d)) ev.push({ t: a.t, kind: 'alert', text: `Alert: ${a.title}`, sev: a.severity });
      for (const e of w.log) if (e.id === 'dev:' + d.name && (e.op === 'isolate' || e.op === 'release')) ev.push({ t: e.t, kind: 'act', text: e.op === 'isolate' ? 'Device isolated from the network (action by Administrator)' : 'Device released from isolation (action by Administrator)' });
      const users = usersOf(w, d);
      for (const m of w.portal.msgs) if (m.clicked && users.includes(m.box)) {
        ev.push({ t: m.t + 4 * MIN, kind: 'ev', text: m.links && m.links.length ? `${m.box} clicked a link in "${m.subject}" (${new URL(m.links[0].url).hostname})` : m.attach && m.attach.length ? `${m.box} opened the attachment ${m.attach[0].name} from "${m.subject}"` : `${m.box} opened "${m.subject}"` });
      }
      if (users[0]) ev.push({ t: d.lastSeen - 2 * HOUR - 7 * MIN, kind: 'ev', text: `${users[0]} signed in (interactive logon)` });
      ev.push({ t: d.lastSeen, kind: 'ev', text: 'Device sent its latest status to Microsoft Defender for Endpoint' });
      ev.push({ t: d.lastSeen - 5 * HOUR - 21 * MIN, kind: 'ev', text: 'Microsoft Defender Antivirus security intelligence updated' });
      return ev.sort((a, b) => b.t - a.t);
    }
    const tlHtml = list => list.length ? `<ol class="msc-tl">${list.map(e => `<li class="msc-tl-${e.kind}"><span class="msc-tlt">${esc(dt(e.t, true))}</span><span class="msc-tlx">${e.sev ? sevHtml(e.sev) + ' ' : ''}${esc(e.text)}</span></li>`).join('')}</ol>` : '<p class="msc-mut">No events.</p>';

    function pgDevice(w) {
      const d = SEC.device(w, S.a);
      if (!d) return notFound('We couldn\'t find that device.', 'devices', 'Go to Device inventory');
      const comp = w.objects.find(o => o.type === 'computer' && lc(o.name) === lc(d.name));
      const users = usersOf(w, d), al = alertsOf(w, d), active = al.filter(a => a.status !== 'Resolved');
      const isoE = d.isolated && lastLog(w, 'dev:' + d.name, ['isolate']);
      const tab = S.devTab || 'overview';
      const acts = (d.isolated ? cbtn('release', 'Release from isolation', 'plug') : cbtn('isolate', 'Isolate device', 'isolate')) +
        cbtn('devact', 'Restrict app execution', 'shieldX', { arg: 'restrict' }) + cbtn('devact', 'Run antivirus scan', 'shieldScan', { arg: 'scan' }) +
        cbtn('devact', 'Collect investigation package', 'box', { arg: 'collect' }) + cbtn('devact', 'Initiate Live Response Session', 'terminal', { arg: 'live' }) +
        `<button class="msc-cbtn" data-act="devmore" aria-label="More actions" title="More actions" aria-haspopup="menu" aria-expanded="false">${I.more}</button>`;
      const details = kv([['Domain', 'mochi.local'], ['OS', `${esc(d.os)}${/Server/.test(d.os) ? '' : ' 24H2'} x64`], ['Health state', esc(d.health || 'Active')], ['Onboarding status', 'Onboarded'],
        ['IP address', `<span class="msc-mono">${esc(d.ip)}</span>`], ['Logged on users', users.map(s => esc(`${person(w, s)} (${s})`)).join('<br>')],
        ['Device value', d.name === 'DC01' ? 'High' : 'Normal'], ['First seen', esc(dt(comp && comp.created))], ['Last device update', esc(dt(d.lastSeen))], ['Tags', tagsHtml(d.tags)]]);
      const alT = tbl({ id: 'devalerts', label: 'Device alerts', rows: al, key: a => a.id, check: false, open: id => go('alert', id), sort: { k: 'first', dir: -1 }, empty: 'No alerts on this device.', cols: [
        { k: 'title', label: 'Alert name', w: 280, v: a => a.title, html: a => `<span class="msc-lnk" role="link" data-href="${esc(urlOf('alert', a.id))}">${esc(a.title)}</span>` },
        { k: 'sev', label: 'Severity', v: a => SEV[a.severity] ?? 0, s: a => a.severity, html: a => sevHtml(a.severity) },
        { k: 'status', label: 'Status', v: a => a.status },
        { k: 'cat', label: 'Category', v: a => catName(a.category) },
        { k: 'first', label: 'First activity', v: a => a.t, s: a => dt(a.t), html: a => esc(dt(a.t)) },
      ] });
      const tl = devTimeline(w, d);
      let body;
      if (tab === 'alerts') body = alT;
      else if (tab === 'timeline') body = `<section class="msc-card">${tlHtml(tl)}</section>`;
      else body = `<div class="msc-g2">
          <section class="msc-card"><h2 class="msc-ct">${devIcon(d)}<span>Device details</span></h2>${details}</section>
          <div class="msc-col">
            <section class="msc-card"><h2 class="msc-ct">${I.shieldAlert}<span>Active alerts</span></h2>
              ${big2(active.length, 'active alerts', `Risk level: ${d.risk || 'No known risks'}`)}
              ${active.length ? `<ul class="msc-clist">${active.map(a => `<li><button class="msc-lnkb" data-go="alert/${esc(a.id)}" data-href="${esc(urlOf('alert', a.id))}">${esc(a.title)}</button><span>${sevHtml(a.severity)} · ${esc(a.status)}</span></li>`).join('')}</ul>` : '<p class="msc-mut">No active alerts on this device.</p>'}
              <div class="msc-cfoot"><button class="msc-lnkb" data-act="devtab" data-arg="alerts">View all alerts (${al.length})</button></div></section>
            <section class="msc-card"><h2 class="msc-ct">${I.clock}<span>Timeline</span></h2>${tlHtml(tl.slice(0, 5))}
              <div class="msc-cfoot"><button class="msc-lnkb" data-act="devtab" data-arg="timeline">Open the full timeline</button></div></section>
          </div></div>`;
      return `<div class="msc-pg">${crumb([['Device inventory', 'devices'], [d.name]])}
        <div class="msc-eh"><span class="msc-ehi">${devIcon(d)}</span><div class="msc-ehx"><h1>${esc(d.name)}</h1>
          <div class="msc-chips"><span class="msc-pill">Risk level: ${riskHtml(d.risk)}</span><span class="msc-pill">Exposure level: ${expHtml(d.exposure)}</span>${d.isolated ? '<span class="msc-pill msc-pill-iso">Isolated</span>' : ''}${tagsHtml(d.tags)}</div></div></div>
        <div class="msc-cmd msc-acts" role="toolbar" aria-label="Device actions">${acts}</div>
        ${d.isolated ? `<div class="msc-iso" role="status">${I.warn}<div><b>This device is isolated</b> from the network. It can still talk to Microsoft Defender for Endpoint, so we keep watching it.${isoE ? ` Isolated by Administrator on ${esc(dt(isoE.t))}.` : ''}</div><button class="msc-btn" data-act="release">Release from isolation</button></div>` : ''}
        ${pageBar()}
        ${tabs([['overview', 'Overview'], ['alerts', 'Incidents and alerts'], ['timeline', 'Timeline']], tab, 'devtab')}
        <div class="msc-tabp">${body}</div></div>`;
    }
    const big2 = (n, lbl, sub) => `<div class="msc-big"><b>${n}</b><span>${esc(lbl)}${sub ? `<br><small>${esc(sub)}</small>` : ''}</span></div>`;

    function pgSubmissions(w) {
      const tab = S.subTab;
      let body;
      if (tab === 'user') {
        const res = fget('submissions', 'result');
        const rows = w.portal.msgs.filter(m => m.reported && (!res || (m.verdict ? VERDICT[m.verdict] : 'Not reviewed') === res));
        const t = tbl({ id: 'subs', label: 'User reported messages', rows, key: m => m.id, check: true, open: id => openMsg(id, 'sub'), sort: { k: 'date', dir: -1 }, empty: 'No user-reported messages.', cols: [
          { k: 'name', label: 'Name', w: 300, v: m => m.subject, html: m => `<span class="msc-lnk" role="link">${esc(m.subject)}</span>` },
          { k: 'sender', label: 'Sender address', v: m => m.from },
          { k: 'by', label: 'Reported by', v: m => m.reported.by + '@mochi.local' },
          { k: 'date', label: 'Date reported', v: m => m.reported.t, s: m => dt(m.reported.t), html: m => esc(dt(m.reported.t)) },
          { k: 'result', label: 'Result', v: m => m.verdict ? VERDICT[m.verdict] : 'Not reviewed', html: m => m.verdict ? `<span class="msc-res msc-res-${m.verdict}">${esc(VERDICT[m.verdict])}</span>` : '<span class="msc-mut">Not reviewed</span>' },
          { k: 'reason', label: 'Reported reason', hide: true, v: () => 'Phishing' },
          { k: 'from', label: 'Reported from', hide: true, v: () => 'Microsoft (Report button)' },
          { k: 'mby', label: 'Marked by', hide: true, v: m => m.verdict ? 'Administrator' : '' },
          { k: 'mdate', label: 'Date marked', hide: true, v: m => { const e = m.verdict && lastLog(w, 'mail:' + m.id, ['verdict']); return e ? e.t : 0; }, html: m => { const e = m.verdict && lastLog(w, 'mail:' + m.id, ['verdict']); return e ? esc(dt(e.t)) : ''; } },
        ] });
        const ns = (S.sel.subs || new Set()).size;
        body = cmdbar(cbtn('markmenu', 'Mark as and notify', 'flag', { arg: 'list', dis: !ns, menu: 1 }) + cbtn('', 'Submit to Microsoft for analysis', 'exportI', { dis: true }) + cbtn('refresh', 'Refresh', 'refresh'), 'subs', { ph: 'Search' }) + filtRow('submissions') + t;
      } else {
        const t = tbl({ id: 'subs-' + tab, label: 'Submissions', rows: [], key: x => x, check: true, empty: 'No submissions to show. Admin submissions you make appear here.', cols: [
          { k: 'name', label: 'Submission name', w: 260, v: () => '' }, { k: 'sender', label: 'Sender', v: () => '' }, { k: 'date', label: 'Date submitted', v: () => '' },
          { k: 'type', label: 'Submission type', v: () => '' }, { k: 'reason', label: 'Reason for submitting', v: () => '' }, { k: 'status', label: 'Status', v: () => '' }, { k: 'result', label: 'Result', v: () => '' }] });
        body = cmdbar(cbtn('', 'Submit to Microsoft for analysis', 'add', { dis: true }) + cbtn('refresh', 'Refresh', 'refresh'), 'subs-' + tab) + t;
      }
      return `<div class="msc-pg"><div class="msc-ph"><h1>Submissions</h1></div>
        <p class="msc-desc">Messages your users reported with the Report button in Outlook show up on the <b>User reported</b> tab. Review each one and mark it so the person who reported it gets your answer.</p>
        ${pageBar()}${tabs(SUBTABS.map(x => [x[0], x[1]]), tab, 'subtab')}${body}</div>`;
    }

    // --- Explorer ---
    function exCrit() { return { start: S.pv['ex.start'] || '', end: S.pv['ex.end'] || '', from: S.pv['ex.from'] || '', dom: S.pv['ex.dom'] || '', rcpt: S.pv['ex.rcpt'] || '', subj: S.pv['ex.subj'] || '' }; }
    function exMatch(m, c) {
      const st = /^\d{4}-\d\d-\d\d$/.test(c.start) ? new Date(c.start + 'T00:00:00').getTime() : -Infinity;
      const en = /^\d{4}-\d\d-\d\d$/.test(c.end) ? new Date(c.end + 'T23:59:59.999').getTime() : Infinity;
      if (m.t < st || m.t > en) return false;
      const list = s => String(s || '').split(/[,;\s]+/).map(x => lc(x.trim())).filter(Boolean);
      const from = lc(m.from), dom = from.split('@')[1] || '', rc = lc(m.box) + '@mochi.local';
      const fs = list(c.from); if (fs.length && !fs.some(x => from.includes(x))) return false;
      const ds = list(c.dom).map(x => x.replace(/^@/, '').replace(/^\*\./, '')); if (ds.length && !ds.some(x => dom === x || dom.endsWith('.' + x))) return false;
      const rs = list(c.rcpt); if (rs.length && !rs.some(x => rc.includes(x))) return false;
      const sj = lc(String(c.subj || '').trim()); if (sj && !lc(m.subject).includes(sj)) return false;
      return true;
    }
    function exRun() { S.exRan = exCrit(); S.sel.ex = new Set(); S.sel.exclk = new Set(); SEC.read(W(), 'portal:explorer', 'gui'); }
    function pgExplorer(w) {
      const c = S.exRan || exCrit();
      const all = w.portal.msgs.filter(m => exMatch(m, c));
      const tab = S.exTab;
      const fld = (k, label, ph, type) => `<label class="msc-fld"><span>${esc(label)}</span><input${type ? ` type="${type}"` : ''} data-pv="ex.${k}" data-enter="exrun" value="${esc(S.pv['ex.' + k] || '')}"${ph ? ` placeholder="${esc(ph)}"` : ''} spellcheck="false" autocomplete="off"></label>`;
      const form = `<div class="msc-exf" role="search">
        <div class="msc-exd">${fld('start', 'Start date', '', 'date')}${fld('end', 'End date', '', 'date')}</div>
        ${fld('from', 'Sender', 'name@domain.com')}${fld('dom', 'Sender domain', 'domain.com')}${fld('rcpt', 'Recipients', 'name@mochi.local')}${fld('subj', 'Subject (contains)', 'Words in the subject')}
        <div class="msc-exb"><button class="msc-btn msc-pri" data-act="exrun">${I.refresh}<span>Refresh</span></button><button class="msc-btn" data-act="exclear">Clear filters</button></div></div>`;
      let t, tid;
      if (tab === 'clicks') {
        tid = 'exclk';
        t = tbl({ id: tid, label: 'URL clicks', rows: all.filter(m => m.clicked), key: m => m.id, check: true, open: id => openMsg(id, 'ex'), sort: { k: 'date', dir: -1 }, empty: 'No clicks found for these filters.', cols: [
          { k: 'date', label: 'Date', v: m => m.t, s: m => dt(m.t, true), html: m => esc(dt(m.t, true)) },
          { k: 'rcpt', label: 'Recipient', v: m => m.box + '@mochi.local' },
          { k: 'url', label: 'URL', v: m => m.links && m.links[0] ? m.links[0].url : (m.attach && m.attach[0] ? m.attach[0].name + ' (attachment)' : ''), html: m => m.links && m.links[0] ? `<span class="msc-mono" data-href="${esc(m.links[0].url)}">${esc(m.links[0].url)}</span>` : esc(m.attach && m.attach[0] ? m.attach[0].name + ' (attachment)' : '') },
          { k: 'verdict', label: 'Click verdict', v: () => 'Allowed' },
          { k: 'subject', label: 'Subject', w: 260, v: m => m.subject, html: m => `<span class="msc-lnk" role="link">${esc(m.subject)}</span>` },
          { k: 'sender', label: 'Sender', v: m => m.from },
        ] });
      } else {
        tid = 'ex';
        t = tbl({ id: tid, label: 'Email', rows: all, key: m => m.id, check: true, open: id => openMsg(id, 'ex'), sort: { k: 'date', dir: -1 }, empty: 'No results found for these filters. Try a wider date range.', cols: [
          { k: 'date', label: 'Date', v: m => m.t, s: m => dt(m.t, true), html: m => esc(dt(m.t, true)) },
          { k: 'subject', label: 'Subject', w: 280, v: m => m.subject, html: m => `<span class="msc-lnk" role="link">${esc(m.subject)}</span>` },
          { k: 'rcpt', label: 'Recipients', v: m => m.box + '@mochi.local' },
          { k: 'sender', label: 'Sender', v: m => m.from },
          { k: 'action', label: 'Delivery action', v: () => 'Delivered' },
          { k: 'loc', label: 'Latest delivery location', v: m => m.folder, html: m => m.folder === 'Deleted Items' ? `<span class="msc-loc-del">${I.del}${esc(m.folder)}</span>` : esc(m.folder) },
          { k: 'clicked', label: 'Clicked', v: m => m.clicked ? 'Yes' : 'No', html: m => m.clicked ? '<span class="msc-yes">Yes</span>' : '<span class="msc-mut">No</span>' },
          { k: 'orig', label: 'Original delivery location', hide: true, v: () => 'Inbox' },
          { k: 'ip', label: 'Sender IP', hide: true, v: m => m.ip },
          { k: 'sdom', label: 'Sender domain', hide: true, v: m => m.from.split('@')[1] || '' },
          { k: 'dir', label: 'Directionality', hide: true, v: m => /@mochi\.local$/i.test(m.from) ? 'Intra-org' : 'Inbound' },
          { k: 'reported', label: 'User reported', hide: true, v: m => m.reported ? 'Yes' : 'No' },
        ] });
      }
      const ns = (S.sel[tid] || new Set()).size;
      return `<div class="msc-pg"><div class="msc-ph"><h1>Explorer</h1></div>
        <p class="msc-desc">Search all email delivered to Mochi Co. mailboxes, then act on the messages you find.</p>
        ${pageBar()}${tabs([['all', 'All email'], ['clicks', 'URL clicks']], tab, 'extab')}${form}
        ${cmdbar(cbtn('takemenu', 'Message actions', 'bolt', { arg: 'list', dis: !ns, menu: 1 }), tid, { search: false, unit: tab === 'clicks' ? 'click' : 'item' })}${t}</div>`;
    }

    // --- Tenant Allow/Block Lists ---
    function pgBlock(w) {
      const tab = S.blockTab;
      const kinds = { dom: ['domain', 'address', undefined, ''], spoof: ['spoof'], url: ['url'], file: ['file'] }[tab];
      const rows = w.portal.block.filter(b => kinds.includes(b.kind));
      const t = tbl({ id: 'block', label: 'Block list', rows, key: b => b.value, check: true, del: vals => openFly({ t: 'blockdel', vals }), sort: { k: 'updated', dir: -1 },
        empty: tab === 'dom' ? 'No domains or addresses are allowed or blocked.' : 'No items to display.', cols: [
          { k: 'value', label: 'Value', w: 220, v: b => b.value, html: b => `<b class="msc-val">${esc(b.value)}</b>` },
          { k: 'action', label: 'Action', v: b => b.action || 'Block', html: b => `<span class="msc-act-b">${I.shieldX}${esc(b.action || 'Block')}</span>` },
          { k: 'by', label: 'Modified by', v: b => b.by },
          { k: 'updated', label: 'Last updated', v: b => b.added, s: b => dt(b.added), html: b => esc(dt(b.added)) },
          { k: 'expires', label: 'Remove on', v: b => b.expires || 'Never' },
          { k: 'notes', label: 'Notes', w: 220, v: b => b.notes || '' },
          { k: 'kind', label: 'Type', hide: true, v: b => cap(b.kind || '') },
        ] });
      const ns = (S.sel.block || new Set()).size;
      return `<div class="msc-pg">${crumb([['Policies & rules', 'block'], ['Tenant Allow/Block Lists']])}<div class="msc-ph"><h1>Tenant Allow/Block Lists</h1></div>
        <p class="msc-desc">Override the filtering verdicts for your organization. Email from a blocked domain or address is stopped and marked as high confidence phishing.</p>
        ${pageBar()}${tabs(BLOCKTABS.map(x => [x[0], x[1]]), tab, 'blocktab')}
        ${cmdbar(cbtn('', 'Allow', 'add', { dis: true, title: 'Allow entries are made from the Submissions page' }) + cbtn('blockadd', 'Block', 'add', { dis: tab !== 'dom' }) + cbtn('blockdel', 'Delete', 'del', { dis: !ns }) + cbtn('refresh', 'Refresh', 'refresh'), 'block', { ph: 'Search' })}${t}</div>`;
    }

    // --- Exchange admin center ---
    function pgMailboxes(w) {
      const rows = mailboxSams(w).map(s => AD.user(w, s));
      const t = tbl({ id: 'mbx', label: 'Mailboxes', rows, key: u => lc(u.sam), check: true, open: sam => openMbx(sam), sort: { k: 'name', dir: 1 }, empty: 'No mailboxes.', cols: [
        { k: 'name', label: 'Display name', w: 200, v: u => u.display || u.name, html: u => `<span class="msc-dn">${avatar(u.display || u.name, 's')}<span class="msc-lnk" role="link">${esc(u.display || u.name)}</span></span>` },
        { k: 'email', label: 'Email address', v: u => u.email || lc(u.sam) + '@mochi.local' },
        { k: 'type', label: 'Recipient type', v: () => 'UserMailbox' },
        { k: 'archive', label: 'Archive status', v: () => 'None' },
        { k: 'mod', label: 'Last modified time', v: u => u.modified || 0, s: u => dt(u.modified), html: u => esc(dt(u.modified)) },
        { k: 'dept', label: 'Department', hide: true, v: u => u.dept },
        { k: 'title', label: 'Title', hide: true, v: u => u.title },
      ] });
      return `<div class="msc-pg"><div class="msc-ph"><h1>Manage mailboxes</h1></div>${pageBar()}
        ${cmdbar(cbtn('', 'Add a shared mailbox', 'add', { dis: true }) + cbtn('refresh', 'Refresh', 'refresh'), 'mbx', { ph: 'Search', unit: 'mailbox', units: 'mailboxes' })}${t}</div>`;
    }
    function pgTrace(w) {
      const c = S.trRan || { from: '', to: '', range: '2' };
      const since = Date.now() - (+c.range || 2) * DAY;
      const list = s => String(s || '').split(/[,;\s]+/).map(x => lc(x.trim())).filter(Boolean);
      const fs = list(c.from), ts = list(c.to);
      const rows = w.portal.msgs.filter(m => m.t >= since && (!fs.length || fs.some(x => lc(m.from).includes(x))) && (!ts.length || ts.some(x => (lc(m.box) + '@mochi.local').includes(x))));
      const t = tbl({ id: 'trace', label: 'Message trace results', rows, key: m => m.id, check: false, open: id => openMsg(id, 'ex'), sort: { k: 'date', dir: -1 }, empty: 'No messages match this trace.', cols: [
        { k: 'date', label: 'Date', v: m => m.t, s: m => dt(m.t, true), html: m => esc(dt(m.t, true)) },
        { k: 'sender', label: 'Sender', v: m => m.from },
        { k: 'rcpt', label: 'Recipient', v: m => m.box + '@mochi.local' },
        { k: 'subject', label: 'Subject', w: 280, v: m => m.subject, html: m => `<span class="msc-lnk" role="link">${esc(m.subject)}</span>` },
        { k: 'status', label: 'Status', v: () => 'Delivered' },
        { k: 'ip', label: 'From IP', hide: true, v: m => m.ip },
      ] });
      const f = (k, l, ph) => `<label class="msc-fld"><span>${esc(l)}</span><input data-pv="tr.${k}" data-enter="trrun" value="${esc(S.pv['tr.' + k] || '')}" placeholder="${esc(ph)}" spellcheck="false" autocomplete="off"></label>`;
      return `<div class="msc-pg"><div class="msc-ph"><h1>Message trace</h1></div>
        <p class="msc-desc">Follow messages as they pass through Exchange Online to see if they were received, delivered or blocked.</p>${pageBar()}
        <div class="msc-exf">${f('from', 'Senders', 'All')}${f('to', 'Recipients', 'All')}
          <label class="msc-fld"><span>Time range</span><select data-pv="tr.range">${[['1', 'Last 1 day'], ['2', 'Last 2 days'], ['7', 'Last 7 days'], ['10', 'Last 10 days']].map(([v, l]) => `<option value="${v}"${(S.pv['tr.range'] || '2') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <div class="msc-exb"><button class="msc-btn msc-pri" data-act="trrun">${I.search}<span>Search</span></button></div></div>
        ${cmdbar('', 'trace', { search: false, unit: 'message' })}${t}</div>`;
    }
    function notFound(text, back, label) {
      return `<div class="msc-pg msc-nf">${I.info}<h1>Page not found</h1><p>${esc(text)}</p><button class="msc-btn msc-pri" data-go="${back}">${esc(label)}</button></div>`;
    }

    // ================================================================
    // EMAIL (the message flyout used by Submissions, Explorer and Message trace)
    // ================================================================
    function bodyHtml(m) {
      return (m.body || []).map(p => {
        const parts = String(p).split(/\[\[(.+?)\]\]/);
        if (parts.length === 1) return `<p>${esc(p)}</p>`;
        return '<p>' + parts.map((s, i) => {
          if (i % 2 === 0) return esc(s);
          const L = (m.links || []).find(l => lc(l.text) === lc(s)) || (m.links || []).find(l => lc(l.text).includes(lc(s)) || lc(s).includes(lc(l.text)));
          return L ? `<a class="msc-mbtn" role="link" tabindex="0" data-href="${esc(L.url)}" data-act="mlink">${esc(s)}</a>` : `<span class="msc-mbtn">${esc(s)}</span>`;
        }).join('') + '</p>';
      }).join('');
    }
    const authChip = (k, v) => { v = lc(v || 'none'); const c = v === 'pass' ? 'ok' : v === 'fail' ? 'bad' : 'neu'; return `<span class="msc-ach msc-ach-${c}">${c === 'ok' ? I.okc : c === 'bad' ? I.errc : I.info}<b>${k}</b>${esc(v === 'softfail' ? 'SoftFail' : cap(v))}</span>`; };
    function msgView(w, m, f) {
      const ext = !/@mochi\.local$/i.test(m.from);
      const sender = m.fromName || m.from;
      const mail = `<article class="msc-mail" aria-label="Email preview">
        <h3 class="msc-msubj">${esc(m.subject)}</h3>
        <div class="msc-mhdr">${avatar(sender)}<div class="msc-mhx">
          <div class="msc-mfrom"><b>${esc(m.fromName || m.from)}</b>${m.fromName ? ` <span>&lt;${esc(m.from)}&gt;</span>` : ''}</div>
          <div class="msc-mto">To: ${esc(person(w, m.box))} &lt;${esc(m.box)}@mochi.local&gt;</div>
          ${m.replyTo && lc(m.replyTo) !== lc(m.from) ? `<div class="msc-mto">Reply-To: ${esc(m.replyTo)}</div>` : ''}</div>
          <div class="msc-mdate">${esc(dOutlook(m.t))}</div></div>
        ${(m.attach || []).length ? `<div class="msc-matt">${m.attach.map(a => `<span class="msc-att">${I.attach}<span>${esc(a.name)}</span><small>${esc(a.size)} KB</small></span>`).join('')}</div>` : ''}
        <div class="msc-mbody">${bodyHtml(m)}</div></article>`;
      const clues = m.verdict && (m.tells || []).length ? `<section class="msc-clue">${I.bulb}<div><h3>Clues</h3><ul>${m.tells.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></section>` : '';
      const hdr = f.hdr ? `<section class="msc-sec"><div class="msc-sech"><h3>Message headers</h3><button class="msc-btn msc-btn-s" data-act="hdrcopy">${I.copy}<span>Copy message header</span></button></div><pre class="msc-hdr" tabindex="0">${esc(SEC.msgHeaders(m, w))}</pre></section>` : '';
      const camp = m.camp ? SEC.campaign(w, m.camp) : [m];
      const clicks = camp.filter(x => x.clicked);
      const side = `
        <section class="msc-sec"><h3>Authentication</h3><div class="msc-achs">${authChip('SPF', m.auth.spf)}${authChip('DKIM', m.auth.dkim)}${authChip('DMARC', m.auth.dmarc)}</div></section>
        <section class="msc-sec"><h3>Sender</h3>${kv([['Sender address', esc(m.from)], ['Sender display name', esc(m.fromName)], ['Sender domain', esc(m.from.split('@')[1] || '')], ['Reply-To', esc(m.replyTo || '')], ['Return-Path', esc(m.returnPath || m.from)], ['Sender IP', `<span class="msc-mono">${esc(m.ip)}</span>`], ['Directionality', ext ? 'Inbound' : 'Intra-org']])}</section>
        <section class="msc-sec"><h3>URLs (${(m.links || []).length})</h3>${(m.links || []).length ? `<ul class="msc-urls">${m.links.map(l => `<li><span class="msc-urlt">${I.link}${esc(l.text)}</span><span class="msc-arrow">&rarr;</span><span class="msc-mono" data-href="${esc(l.url)}">${esc(l.url)}</span></li>`).join('')}</ul>` : '<p class="msc-mut">No URLs in this message.</p>'}</section>
        <section class="msc-sec"><h3>Attachments (${(m.attach || []).length})</h3>${(m.attach || []).length ? `<ul class="msc-urls">${m.attach.map(a => `<li><span class="msc-urlt">${I.attach}${esc(a.name)}</span><span class="msc-mut">${esc(a.size)} KB</span></li>`).join('')}</ul>` : '<p class="msc-mut">No attachments.</p>'}</section>
        <section class="msc-sec"><h3>Delivery</h3>${kv([['Recipient', `${esc(m.box)}@mochi.local`], ['Received', esc(dt(m.t, true))], ['Delivery action', 'Delivered'], ['Original delivery location', 'Inbox'], ['Latest delivery location', esc(m.folder)], ['Network message ID', `<span class="msc-mono">${esc(m.id)}.${esc(m.camp || 'x')}</span>`]])}</section>
        <section class="msc-sec"><h3>URL clicks</h3>${clicks.length ? `<ul class="msc-clicks">${clicks.map(x => `<li>${avatar(person(w, x.box), 's')}<div><b>${esc(person(w, x.box))}</b> <span class="msc-mut">${esc(x.box)}@mochi.local</span><br><span class="msc-small">${(x.links || []).length ? `Clicked <span class="msc-mono" data-href="${esc(x.links[0].url)}">${esc(x.links[0].url)}</span>` : (x.attach || []).length ? `Opened the attachment ${esc(x.attach[0].name)}` : 'Opened the message'} · Click verdict: Allowed</span></div></li>`).join('')}</ul>` : `<p class="msc-mut">Nobody has clicked anything in ${m.camp && camp.length > 1 ? `the ${camp.length} copies of this email` : 'this email'}.</p>`}</section>
        ${m.reported ? `<section class="msc-sec"><h3>User report</h3>${kv([['Reported by', `${esc(person(w, m.reported.by))} (${esc(m.reported.by)}@mochi.local)`], ['Date reported', esc(dt(m.reported.t))], ['Result', m.verdict ? `<span class="msc-res msc-res-${m.verdict}">${esc(VERDICT[m.verdict])}</span>` : 'Not reviewed']])}</section>` : ''}`;
      return (f.note ? mbar(f.note.kind, esc(f.note.text), 'flynote') : '') + clues + hdr + `<div class="msc-mgrid"><div class="msc-mcol">${mail}</div><div class="msc-scol">${side}</div></div>`;
    }

    // ================================================================
    // FLYOUTS (panels that slide in from the right) and dialogs
    // ================================================================
    const radio = (f, name, opts, cur) => opts.map(([v, l, sub]) => `<label class="msc-radio"><input type="radio" name="${name}-${f.id}" data-v="${name}" value="${esc(v)}"${cur === v ? ' checked' : ''}><span>${esc(l)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></label>`).join('');
    const field = (label, inner, o = {}) => `<label class="msc-field"><span class="msc-flab">${esc(label)}${o.req ? '<i class="msc-req" aria-hidden="true">*</i>' : ''}</span>${inner}${o.hint ? `<small class="msc-hint">${esc(o.hint)}</small>` : ''}</label>`;
    const ta = (f, k, ph, o = {}) => `<textarea data-v="${k}" rows="${o.rows || 3}" placeholder="${esc(ph)}"${o.req ? ' aria-required="true"' : ''} spellcheck="false">${esc(f.v[k] || '')}</textarea>`;
    const done = (title, html) => `<div class="msc-done">${I.okc}<h3>${esc(title)}</h3>${html}</div>`;
    const btnDone = '<button class="msc-btn msc-pri" data-act="flyclose">Done</button>';
    const btnCancel = (l, auto) => `<button class="msc-btn" data-act="flyclose"${auto ? ' data-autofocus' : ''}>${esc(l || 'Cancel')}</button>`;
    const need = (k) => ` data-need="${k}"`;

    const FLY = {
      msg(f, w) {
        const m = SEC.msg(w, f.mid); if (!m) return null;
        const cmd = (m.reported ? cbtn('markmenu', 'Mark as and notify', 'flag', { arg: 'm|' + m.id, menu: 1 }) : '') + cbtn('takemenu', 'Take action', 'bolt', { arg: 'm|' + m.id, menu: 1 }) + cbtn('hdr', f.hdr ? 'Hide message headers' : 'View message headers', 'doc');
        return { size: 'l', title: m.subject, sub: `${esc(m.from)} &rarr; ${esc(m.box)}@mochi.local · ${esc(dt(m.t))}`, cmd, body: msgView(w, m, f) };
      },
      take(f, w) {
        const list = f.ids.map(id => SEC.msg(w, id)).filter(Boolean);
        if (f.done) return { size: 'm', title: 'Action submitted', body: done(f.done.op === 'delete' ? 'Messages moved to Deleted Items' : 'Messages moved to the Inbox',
          `<p>${f.done.changed ? `${plural(f.done.changed, 'message')} ${f.done.changed === 1 ? 'was' : 'were'} moved to ${f.done.op === 'delete' ? 'the Deleted Items folder' : 'the Inbox'}.` : `Nothing had to move: ${f.done.op === 'delete' ? 'these messages were already in Deleted Items' : 'these messages were already in the Inbox'}.`}${f.done.skipped ? ` ${plural(f.done.skipped, 'message')} ${f.done.skipped === 1 ? 'was' : 'were'} already there.` : ''}</p><p class="msc-mut">You can track this remediation in the Action center.</p>`), foot: btnDone };
        if (!list.length) return null;
        const op = f.v.op || f.op;
        return { size: 'm', title: `Take action on ${plural(list.length, 'message')}`, sub: 'Choose what to do with the selected email.',
          body: `<fieldset class="msc-fs"><legend>Move to mailbox folder</legend>${radio(f, 'op', [['delete', 'Deleted items', 'Soft delete: the message leaves the Inbox. The user can still recover it.'], ['inbox', 'Inbox', 'Put messages back in the Inbox.']], op)}</fieldset>
            ${field('Remediation name', `<input data-v="name" value="${esc(f.v.name ?? `${op === 'delete' ? 'Soft delete' : 'Move to inbox'} - ${dt(Date.now())}`)}" spellcheck="false">`)}
            <h3 class="msc-h3">Messages (${list.length})</h3><ul class="msc-mlist">${list.slice(0, 12).map(m => `<li><b>${esc(m.subject)}</b><span>${esc(m.from)} &rarr; ${esc(m.box)}@mochi.local · ${esc(m.folder)}</span></li>`).join('')}${list.length > 12 ? `<li class="msc-mut">and ${list.length - 12} more</li>` : ''}</ul>`,
          foot: `<button class="msc-btn msc-pri" data-act="takeok">Submit</button>${btnCancel()}` };
      },
      manage(f, w) {
        const list = f.ids.map(id => alertById(w, id)).filter(Boolean); if (!list.length) return null;
        if (f.v.status == null) f.v.status = list[0].status;
        return { size: 's', title: list.length > 1 ? `Manage ${list.length} alerts` : 'Manage alert', sub: list.length === 1 ? esc(list[0].title) : '',
          body: `${list.length > 1 ? `<ul class="msc-mlist">${list.map(a => `<li><b>${esc(a.title)}</b><span>${esc(a.device)} · ${esc(a.status)}</span></li>`).join('')}</ul>` : ''}
            ${field('Status', `<select data-v="status" data-autofocus>${['New', 'In progress', 'Resolved'].map(s => `<option${f.v.status === s ? ' selected' : ''}>${s}</option>`).join('')}</select>`)}
            ${field('Assign to', '<input value="Unassigned" disabled>')}
            ${field('Comment', ta(f, 'comment', 'Add a comment'))}`,
          foot: `<button class="msc-btn msc-pri" data-act="manageok">Save</button>${btnCancel()}` };
      },
      iso(f, w) {
        const d = SEC.device(w, f.dev); if (!d) return null;
        if (f.done) return { size: 's', title: 'Isolate device', body: done('Action submitted', `<p><b>${esc(d.name)}</b> is being isolated from the network. When it's done, the device page shows a banner and the action changes to <b>Release from isolation</b>.</p>`), foot: btnDone };
        return { size: 's', title: 'Isolate device', sub: esc(d.name),
          body: `<p>Isolating the device will disconnect it from the network while keeping it connected to Microsoft Defender for Endpoint, which continues to monitor the device. The device user gets a notification. You can release the device from isolation at any time.</p>
            <fieldset class="msc-fs"><legend>Isolation type</legend>${radio(f, 'type', [['full', 'Full', 'Block all network traffic except Microsoft Defender for Endpoint.'], ['selective', 'Selective', 'Also allow Outlook and Microsoft Teams to keep working.']], f.v.type || 'full')}</fieldset>
            ${field('Comment', ta(f, 'comment', 'Why are you isolating this device?', { req: 1 }), { req: 1, hint: 'A comment is required. It is saved in the Action center history.' })}`,
          foot: `<button class="msc-btn msc-pri" data-act="isook"${need('comment')}${(f.v.comment || '').trim() ? '' : ' disabled'}>Confirm</button>${btnCancel()}` };
      },
      rel(f, w) {
        const d = SEC.device(w, f.dev); if (!d) return null;
        if (f.done) return { size: 's', title: 'Release from isolation', body: done('Action submitted', `<p><b>${esc(d.name)}</b> is being released from isolation and will reconnect to the network.</p>`), foot: btnDone };
        return { size: 's', title: 'Release from isolation', sub: esc(d.name),
          body: `<p>Releasing the device from isolation will reconnect it to the network. Only do this once the threat on the device is cleaned up.</p>${field('Comment', ta(f, 'comment', 'Why are you releasing this device?', { req: 1 }), { req: 1 })}`,
          foot: `<button class="msc-btn msc-pri" data-act="relok"${need('comment')}${(f.v.comment || '').trim() ? '' : ' disabled'}>Confirm</button>${btnCancel()}` };
      },
      devact(f, w) {
        const d = SEC.device(w, f.dev), A = DEVACT[f.act]; if (!d || !A) return null;
        if (f.done) return { size: 's', title: A.title, body: done('Action submitted', `<p><b>${esc(A.title)}</b> was submitted for <b>${esc(d.name)}</b>. Check the Action center for its status.</p>`), foot: btnDone };
        const ok = A.noComment || (f.v.comment || '').trim();
        return { size: 's', title: A.title, sub: esc(d.name),
          body: `<p>${esc(A.text)}</p>${A.scan ? `<fieldset class="msc-fs"><legend>Scan type</legend>${radio(f, 'scan', [['quick', 'Quick scan'], ['full', 'Full scan']], f.v.scan || 'quick')}</fieldset>` : ''}${A.noComment ? '' : field('Comment', ta(f, 'comment', 'Add a comment', { req: 1 }), { req: 1 })}`,
          foot: `<button class="msc-btn msc-pri" data-act="devactok"${A.noComment ? '' : need('comment')}${ok ? '' : ' disabled'}>Confirm</button>${btnCancel()}` };
      },
      blockadd(f) {
        return { size: 's', title: 'Block domains & addresses',
          body: `${f.err ? mbar('error', esc(f.err)) : ''}
            ${field('Domains & addresses', ta(f, 'vals', 'Example: fabrikam.com or someone@fabrikam.com', { rows: 5 }), { hint: 'Add up to 20 entries, one per line.' })}
            ${field('Remove allow/block entry after', '<select data-v="expire"><option>Never</option></select>')}
            ${field('Optional note', ta(f, 'note', 'Why is this blocked?', { rows: 2 }))}`,
          foot: `<button class="msc-btn msc-pri" data-act="blockaddok">Add</button>${btnCancel()}` };
      },
      blockdel(f) {
        return { size: 'dlg', title: f.vals.length > 1 ? `Delete ${f.vals.length} entries?` : 'Delete this entry?',
          body: `<p>${f.vals.length > 1 ? 'These entries' : 'This entry'} will be removed from the block list. Email from ${f.vals.length > 1 ? 'them' : 'it'} will be filtered normally again.</p><ul class="msc-mlist">${f.vals.map(v => `<li><b>${esc(v)}</b></li>`).join('')}</ul>`,
          foot: `<button class="msc-btn msc-pri msc-danger" data-act="blockdelok">Delete</button>${btnCancel('Cancel', 1)}` };
      },
      cols(f) {
        const T = S.tbl[f.tid]; if (!T) return null;
        if (!f.init) { f.init = 1; for (const c of T.cols) f.v['c_' + c.k] = !(S.hid[f.tid] || new Set()).has(c.k); }
        return { size: 's', title: 'Customize columns', sub: 'Choose the columns to show in the table.',
          body: `<div class="msc-cklist">${T.cols.map((c, i) => `<label class="msc-ckl"><input type="checkbox" data-v="c_${c.k}"${f.v['c_' + c.k] ? ' checked' : ''}${i === 0 ? ' disabled' : ''}><span>${esc(c.label)}</span></label>`).join('')}</div>`,
          foot: `<button class="msc-btn msc-pri" data-act="colsok">Apply</button><button class="msc-btn" data-act="colsreset">Reset</button>${btnCancel()}` };
      },
      mbx(f, w) {
        const u = AD.user(w, f.sam); if (!u) return null;
        const tab = f.tab || 'general', name = u.display || u.name, email = u.email || f.sam + '@mochi.local';
        let body;
        if (tab === 'mailbox') {
          body = `<section class="msc-sec"><h3>Email apps</h3>${kv([['Outlook on the web', 'Enabled'], ['Outlook desktop (MAPI)', 'Enabled'], ['Exchange Web Services', 'Enabled'], ['Mobile (Exchange ActiveSync)', 'Enabled'], ['IMAP', 'Disabled'], ['POP3', 'Disabled']])}</section>
            <section class="msc-sec"><h3>Mailbox permissions</h3>${kv([['Read and manage (Full Access)', 'None'], ['Send as', 'None'], ['Send on behalf', 'None']])}</section>
            <section class="msc-sec"><h3>Email forwarding</h3><p>Forwarding is turned <b>off</b> for this mailbox.</p><p class="msc-mut msc-small">Inbox rules can still forward mail. Check the Inbox rules on the General tab.</p></section>
            <section class="msc-sec"><h3>Automatic replies</h3><p>Off</p></section>
            <section class="msc-sec"><h3>Mailbox policies</h3>${kv([['Sharing policy', 'Default Sharing Policy'], ['Role assignment policy', 'Default Role Assignment Policy'], ['Retention policy', 'Default MRM Policy'], ['Address book policy', 'None']])}</section>`;
        } else if (tab === 'others') {
          body = `<section class="msc-sec"><h3>Custom attributes</h3><p class="msc-mut">No custom attributes are set.</p></section>
            <section class="msc-sec"><h3>Mailbox archive</h3><p>None</p></section>
            <section class="msc-sec"><h3>Litigation hold</h3><p>Off</p></section>`;
        } else {
          const rules = SEC.inboxRules(w, f.sam);
          const si = (w.portal.signins || []).filter(s => lc(s.user) === lc(f.sam)).sort((a, b) => b.t - a.t);
          body = `<section class="msc-sec"><h3>Basic information</h3>${kv([['Display name', esc(name)], ['First name', esc(u.given)], ['Last name', esc(u.surname)], ['Email address', esc(email)], ['Title', esc(u.title)], ['Department', esc(u.dept)], ['Office', esc(u.office)], ['Phone', esc(u.phone)]])}</section>
            <section class="msc-sec"><div class="msc-sech"><h3>Inbox rules (${rules.length})</h3></div>
              ${rules.length ? `<div class="msc-tw"><table class="msc-tbl msc-tbl-w"><thead><tr><th>Name</th><th>On</th><th>Conditions</th><th>Actions</th><th>Created</th><th>Created from IP</th><th><span class="msc-vh">Delete</span></th></tr></thead><tbody>${rules.map(r => `<tr>
                <td><b class="msc-rname">${esc(r.name)}</b></td>
                <td><button class="msc-sw${r.enabled ? ' on' : ''}" role="switch" aria-checked="${!!r.enabled}" aria-label="Rule ${esc(r.name)} on" data-act="ruletog" data-arg="${esc(r.id)}"><i></i></button><span class="msc-vh">${r.enabled ? 'On' : 'Off'}</span></td>
                <td class="msc-w1">${esc(r.cond)}</td><td class="msc-w2"><ul class="msc-ul">${(r.actions || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></td>
                <td class="msc-nw">${esc(dt(r.created))}</td><td class="msc-nw"><span class="msc-mono">${esc(r.createdFrom || '')}</span></td>
                <td><button class="msc-ib" data-act="ruledel" data-arg="${esc(r.id)}" title="Delete rule" aria-label="Delete rule ${esc(r.name)}">${I.del}</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="msc-mut">This mailbox has no inbox rules.</p>'}</section>
            <section class="msc-sec"><h3>Recent sign-ins</h3>
              ${si.length ? `<div class="msc-tw"><table class="msc-tbl msc-tbl-w"><thead><tr><th>Time</th><th>IP address</th><th>Application</th><th>Location</th><th>Result</th></tr></thead><tbody>${si.map(s => `<tr><td class="msc-nw">${esc(dt(s.t))}</td><td class="msc-nw"><span class="msc-mono">${esc(s.ip)}</span></td><td>${esc(s.app)}</td><td>${esc(s.country)}</td><td>${s.ok ? '<span class="msc-ok">Success</span>' : '<span class="msc-bad">Failure</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="msc-mut">No sign-ins in the last 7 days.</p>'}</section>`;
        }
        return { size: 'm', title: name, head: `<div class="msc-mbxh">${avatar(name, 'l')}<div><h2>${esc(name)}</h2><p>${esc(email)}</p><p class="msc-mut msc-small">User mailbox · ${esc(u.title || '')}${u.dept ? ' · ' + esc(u.dept) : ''}</p></div></div>`,
          body: (f.note ? mbar(f.note.kind, esc(f.note.text), 'flynote') : '') + tabs([['general', 'General'], ['mailbox', 'Mailbox'], ['others', 'Others']], tab, 'mbxtab') + `<div class="msc-tabp">${body}</div>` };
      },
      ruledel(f, w) {
        const r = w.portal.rules.find(x => x.id === f.rid); if (!r) return null;
        return { size: 'dlg', title: 'Delete inbox rule?', body: `<p>Are you sure you want to delete the inbox rule <b>"${esc(r.name)}"</b> from ${esc(person(w, r.box))}'s mailbox? This can't be undone.</p>`,
          foot: `<button class="msc-btn msc-pri msc-danger" data-act="ruledelok">Delete</button>${btnCancel('Cancel', 1)}` };
      },
    };

    function openFly(f) {
      const src = actSrc && actSrc.isConnected ? actSrc.closest('[data-act],[data-go],tr,button,a') || actSrc : null;
      const ae = menuAnchor || src || document.activeElement;
      f.id = 'f' + (++S.fseq); f.v = f.v || {}; f.ret = ae && root.contains(ae) ? fkOf(ae) : null;
      // Opened from the page (not from inside a panel): it replaces any open panel, like the real portal.
      if (!(ae && ae.closest && ae.closest('[data-fid]'))) S.flys = [];
      S.flys.push(f); closeMenu(); draw();
    }
    const flyFor = node => { const b = node && node.closest && node.closest('[data-fid]'); return b ? S.flys.find(f => f.id === b.dataset.fid) || null : null; };
    function popFly(f) { const i = S.flys.indexOf(f); if (i >= 0) { S.refocus = f.ret; S.flys.splice(i); } }
    function closeFly(f) { popFly(f); draw(); }
    function openMsg(id, from) { S.flys = S.flys.filter(f => f.t !== 'msg'); openFly({ t: 'msg', mid: id, from }); }
    function openMbx(sam) {
      const w = W(), u = AD.user(w, sam); if (!u) return;
      const key = Object.keys(SEC.HOME_PC).find(s => lc(s) === lc(sam)) || lc(u.sam);
      S.flys = S.flys.filter(f => f.t !== 'mbx');
      openFly({ t: 'mbx', sam: key, tab: 'general' });
      SEC.read(W(), 'portal:rules:' + key, 'gui');
    }

    function drawFlys(w) {
      const keep = new Set();
      let newFocus = null;
      S.flys = S.flys.filter(f => { f._d = FLY[f.t] ? FLY[f.t](f, w) : null; return !!f._d; });
      S.flys.forEach((f, i) => {
        const d = f._d; delete f._d; keep.add(f.id);
        let box = host.querySelector(`[data-fid="${f.id}"]`), fresh = false;
        if (!box) { box = document.createElement('div'); box.dataset.fid = f.id; host.appendChild(box); fresh = true; }
        const sc = box.querySelector('.msc-fb'), st = sc ? sc.scrollTop : 0;
        if (d.size === 'dlg') {
          box.className = 'msc-dlgw';
          box.innerHTML = `<div class="msc-dlg" role="alertdialog" aria-modal="true" aria-label="${esc(d.title)}"><h2>${esc(d.title)}</h2><div class="msc-fb">${d.body}</div><div class="msc-ff">${d.foot || ''}</div></div>`;
        } else {
          box.className = `msc-fly msc-fly-${d.size}`;
          box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', d.title);
          box.innerHTML = `<div class="msc-fh">${d.head || `<div class="msc-fhx"><h2>${esc(d.title)}</h2>${d.sub ? `<p class="msc-fsub">${d.sub}</p>` : ''}</div>`}<button class="msc-ib" data-act="flyclose" aria-label="Close" title="Close">${I.close}</button></div>${d.cmd ? `<div class="msc-cmd msc-fcmd" role="toolbar">${d.cmd}</div>` : ''}<div class="msc-fb">${d.body}</div>${d.foot ? `<div class="msc-ff">${d.foot}</div>` : ''}`;
        }
        box.style.zIndex = String(10 + i);
        const nsc = box.querySelector('.msc-fb'); if (nsc) nsc.scrollTop = st;
        if (fresh) newFocus = box.querySelector('[data-autofocus]') || box.querySelector('textarea') || box.querySelector('input[type=radio]:checked') ||
          box.querySelector('input:not([disabled]):not([type=radio]):not([type=checkbox]), select') || box.querySelector('.msc-fb .msc-cbtn, .msc-fcmd .msc-cbtn, .msc-ff .msc-btn, [data-act=flyclose]');
      });
      host.querySelectorAll('[data-fid]').forEach(b => { if (!keep.has(b.dataset.fid)) b.remove(); });
      host.classList.toggle('on', S.flys.length > 0);
      return newFocus;
    }

    // ---------------- menus (dropdowns) ----------------
    let menuEl = null, menuAnchor = null, actSrc = null;
    function closeMenu(refocus) {
      if (!menuEl) return;
      menuEl.remove(); menuEl = null;
      if (menuAnchor) { menuAnchor.setAttribute('aria-expanded', 'false'); if (refocus && menuAnchor.isConnected) menuAnchor.focus(); }
      menuAnchor = null;
    }
    function menu(anchor, items) {
      if (menuEl && menuAnchor === anchor) { closeMenu(); return; }
      closeMenu();
      const m = document.createElement('div');
      m.className = 'msc-menu'; m.setAttribute('role', 'menu');
      m.innerHTML = items.map((it, i) => it.sep ? '<div class="msc-msep" role="separator"></div>' : `<button class="msc-mi" role="menuitem" data-i="${i}"${it.dis ? ' disabled' : ''}>${it.check != null ? `<span class="msc-mck">${it.check ? I.tick : ''}</span>` : ''}${it.icon ? I[it.icon] : ''}<span>${esc(it.label)}</span></button>`).join('');
      root.appendChild(m);
      const rr = root.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
      let x = ar.left - rr.left, y = ar.bottom - rr.top + 2;
      if (x + m.offsetWidth > rr.width - 4) x = Math.max(4, rr.width - m.offsetWidth - 4);
      if (y + m.offsetHeight > rr.height - 4) y = Math.max(4, ar.top - rr.top - m.offsetHeight - 2);
      m.style.left = x + 'px'; m.style.top = y + 'px';
      m.addEventListener('click', e => { const b = e.target.closest('.msc-mi'); if (!b || b.disabled) return; e.stopPropagation(); const it = items[+b.dataset.i]; closeMenu(true); it.run(); });
      m.addEventListener('keydown', e => {
        const bs = [...m.querySelectorAll('.msc-mi:not(:disabled)')], i = bs.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); (bs[(i + 1) % bs.length] || bs[0]).focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); (bs[(i - 1 + bs.length) % bs.length] || bs[0]).focus(); }
        else if (e.key === 'Home') { e.preventDefault(); bs[0] && bs[0].focus(); }
        else if (e.key === 'End') { e.preventDefault(); bs[bs.length - 1] && bs[bs.length - 1].focus(); }
        else if (e.key === 'Tab') { closeMenu(); }
      });
      menuEl = m; menuAnchor = anchor; anchor.setAttribute('aria-expanded', 'true');
      const first = m.querySelector('.msc-mi:not(:disabled)'); if (first) first.focus({ preventScroll: true });
    }

    // ================================================================
    // NAVIGATION + DRAWING
    // ================================================================
    function go(r, a, o = {}) {
      if (r === 'hunt') { if (ctx.open) ctx.open('hunt', 'query'); return; } // Advanced hunting opens in its own window
      if (!ROUTES[r]) r = 'home';
      a = a || '';
      if (!o.noHist && S.r && (S.r !== r || S.a !== a)) { S.back.push({ r: S.r, a: S.a }); if (S.back.length > 50) S.back.shift(); S.fwd = []; }
      if (S.r !== r || S.a !== a) { S.devTab = 'overview'; }
      S.r = r; S.a = a; S.bar = null; S.flys = []; S.navx = false;
      closeMenu();
      enter();
      draw(true);
    }
    function enter() { // log the "looks" the grader's verify star counts
      const w = W();
      if (S.r === 'submissions' && S.subTab === 'user') SEC.read(w, 'portal:submissions', 'gui');
      else if (S.r === 'explorer') exRun();
      else if (S.r === 'block') SEC.read(w, 'portal:block', 'gui');
      else if (S.r === 'device') { const d = SEC.device(w, S.a); if (d) { S.a = d.name; SEC.read(w, 'dev:' + d.name, 'gui'); } }
      else if (S.r === 'alert') { const al = alertById(w, S.a); if (al) SEC.read(w, 'alert:' + al.id, 'gui'); }
      else if (S.r === 'trace' && !S.trRan) S.trRan = { from: '', to: '', range: '2' };
    }
    function reload() {
      const mb = S.flys.find(f => f.t === 'mbx');
      S.flys = []; S.bar = null; closeMenu();
      enter();
      if (mb) openMbx(mb.sam); else draw();
    }
    function navHtml() {
      const R = ROUTES[S.r], cur = R.nav;
      const item = it => {
        if (it.kids) {
          const open = S.navOpen[it.id] !== false, active = it.kids.some(k => k.go === cur);
          return `<button class="msc-ni${active ? ' act' : ''}${active && !open ? ' on' : ''}" data-act="navexp" data-arg="${it.id}" aria-expanded="${open}" title="${esc(it.label)}">${I[it.icon]}<span class="msc-nl">${esc(it.label)}</span><span class="msc-chev">${open ? I.chevU : I.chevD}</span></button>` +
            (open ? it.kids.map(k => `<button class="msc-ni msc-nk${k.go === cur ? ' on' : ''}" data-go="${k.go}" data-href="${esc(urlOf(k.go))}"${k.go === cur ? ' aria-current="page"' : ''}><span class="msc-nl">${esc(k.label)}</span></button>`).join('') : '');
        }
        return `<button class="msc-ni${it.go === cur ? ' on' : ''}" data-go="${it.go}" data-href="${esc(urlOf(it.go))}" title="${esc(it.label)}"${it.go === cur ? ' aria-current="page"' : ''}>${I[it.icon]}<span class="msc-nl">${esc(it.label)}</span>${it.ext ? `<span class="msc-chev msc-ext">${I.ext}</span>` : ''}</button>`;
      };
      return `<button class="msc-ni msc-ham" data-act="navtoggle" aria-label="Collapse or expand navigation" title="Collapse or expand navigation">${I.menu}</button>` +
        NAV[R.site].map(g => g.group ? `<div class="msc-ngw"><button class="msc-ng" data-act="navgrp" data-arg="${esc(g.group)}" aria-expanded="${!S.grpClosed[g.group]}"><span class="msc-nl">${esc(g.group)}</span><span class="msc-chev">${S.grpClosed[g.group] ? I.chevD : I.chevU}</span></button><div class="msc-ngi${S.grpClosed[g.group] ? ' closed' : ''}">${g.items.map(item).join('')}</div></div>` : item(g)).join('');
    }
    function topHtml() {
      const eac = ROUTES[S.r].site === 'eac';
      return `<button class="msc-waf" data-act="waffle" aria-label="App launcher" title="App launcher" aria-haspopup="menu" aria-expanded="false">${I.waffle}</button>
        <span class="msc-brand">${eac ? 'Exchange admin center' : 'Microsoft Defender'}</span>
        <div class="msc-gs">${I.search}<input data-pv="gsearch" data-enter="gsearch" placeholder="Search" aria-label="Search" value="${esc(S.pv.gsearch || '')}" spellcheck="false" autocomplete="off"></div>
        <span class="msc-tsp"></span>
        <button class="msc-ti" aria-label="Settings" title="Settings">${I.gear}</button>
        <button class="msc-ti" aria-label="Help" title="Help">${I.help}</button>
        <button class="msc-me" aria-label="Account manager for Administrator" title="Administrator&#10;administrator@mochi.local">AD</button>`;
    }
    function pageHtml(w) {
      switch (S.r) {
        case 'alerts': return pgAlerts(w);
        case 'alert': return pgAlert(w);
        case 'devices': return pgDevices(w);
        case 'device': return pgDevice(w);
        case 'submissions': return pgSubmissions(w);
        case 'explorer': return pgExplorer(w);
        case 'block': return pgBlock(w);
        case 'mailboxes': return pgMailboxes(w);
        case 'trace': return pgTrace(w);
        default: return pgHome(w);
      }
    }
    const fkOf = n => n && n.getAttribute ? (n.getAttribute('data-fk') || (n.dataset.act ? `a|${n.dataset.act}|${n.dataset.arg || ''}` : n.dataset.go ? 'g|' + n.dataset.go : n.dataset.pv ? 'p|' + n.dataset.pv : n.dataset.v ? `v|${n.dataset.v}|${n.value || ''}` : null)) : null;
    function draw(resetScroll) {
      if (!S.r) return;
      const w = W(); if (!w || !w.portal) return;
      closeMenu();
      const ae = document.activeElement, inRoot = ae && root.contains(ae) && ae !== root;
      const fk = inRoot ? fkOf(ae) : null, flyId = inRoot ? (flyFor(ae) || {}).id : null;
      const selS = inRoot && 'selectionStart' in ae ? (() => { try { return [ae.selectionStart, ae.selectionEnd]; } catch (e) { return null; } })() : null;
      const st = resetScroll ? 0 : main.scrollTop;
      root.classList.toggle('msc-navc', !!S.navc);
      root.classList.toggle('msc-navx', !!S.navx);
      const R = ROUTES[S.r], path = R.path(S.a);
      urlEl.innerHTML = `<span class="msc-uh">https://</span><b>${R.site === 'eac' ? EAC_HOST : DEF_HOST}</b>${esc(path)}`;
      root.querySelector('.msc-addr').title = urlOf(S.r, S.a);
      root.querySelector('[data-act=eback]').disabled = !S.back.length;
      root.querySelector('[data-act=efwd]').disabled = !S.fwd.length;
      topEl.innerHTML = topHtml();
      navEl.innerHTML = navHtml();
      main.innerHTML = pageHtml(w);
      main.scrollTop = st;
      const nf = drawFlys(w);
      hideBubble();
      const refocus = S.refocus; S.refocus = null;
      if (nf) { nf.focus({ preventScroll: true }); return; }
      if (inRoot) {
        const scope = flyId ? host.querySelector(`[data-fid="${flyId}"]`) : root;
        const cands = fk && scope ? scope.querySelectorAll('[data-fk],[data-act],[data-go],[data-pv],[data-v]') : [];
        let hit = null;
        for (const n of cands) if (fkOf(n) === fk && !(flyId == null && host.contains(n))) { hit = n; break; }
        if (!hit && refocus) { // a flyout closed: go back to the button that opened it
          const top = S.flys.length ? host.querySelector(`[data-fid="${S.flys[S.flys.length - 1].id}"]`) : null;
          for (const n of (top || main).querySelectorAll('[data-fk],[data-act],[data-go],[data-pv],[data-v]')) if (fkOf(n) === refocus) { hit = n; break; }
          if (!hit && !top && refocus.startsWith('r|')) { // its row was deleted: land on the table's current row
            const tid = CSS.escape(refocus.split('|')[1]);
            hit = main.querySelector(`tr[data-tr="${tid}"][tabindex="0"]`) || main.querySelector(`tr[data-tr="${tid}"]`);
          }
        }
        if (hit) { hit.focus({ preventScroll: true }); if (selS && 'setSelectionRange' in hit) { try { hit.setSelectionRange(selS[0], selS[1]); } catch (e) { /* not a text input */ } } }
        else { // the focused thing went away (e.g. its flyout closed): keep focus in the page so Esc/F5 still work
          const top = S.flys.length && host.querySelector(`[data-fid="${S.flys[S.flys.length - 1].id}"]`);
          const t = top && top.querySelector('.msc-ff .msc-btn, [data-act=flyclose]');
          (t || root).focus({ preventScroll: true });
        }
      }
    }

    // ---------------- the Edge status bubble (shows a link's real address on hover) ----------------
    function showBubble(url) { sb.textContent = url; sb.hidden = false; }
    function hideBubble() { sb.hidden = true; }
    root.addEventListener('mouseover', e => { const a = e.target.closest('[data-href]'); if (a && root.contains(a)) showBubble(a.dataset.href); });
    root.addEventListener('mouseout', e => { const a = e.target.closest('[data-href]'); if (a && !(e.relatedTarget && a.contains(e.relatedTarget))) hideBubble(); });
    root.addEventListener('focusin', e => { const a = e.target.closest && e.target.closest('[data-href]'); if (a) showBubble(a.dataset.href); else hideBubble(); });
    root.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('[data-href]')) hideBubble(); });

    // ================================================================
    // ACTIONS
    // ================================================================
    function changed() { ctx.changed(); }
    function toggleSel(tid, k) { const s = S.sel[tid] = S.sel[tid] || new Set(); if (s.has(k)) s.delete(k); else s.add(k); S.rowf[tid] = k; draw(); }
    function markAs(ids, v, f) {
      const w = W(); let n = 0;
      for (const id of ids) { const m = SEC.msg(w, id); if (m) { SEC.setVerdict(w, m, v, 'gui'); n++; } }
      if (!n) return;
      changed();
      const txt = n === 1 ? `Marked as ${VERDICT[v]}. The person who reported it gets an email with your result.` : `${n} messages marked as ${VERDICT[v]}. The people who reported them get an email with your result.`;
      if (f && fwdOf(f)) f.note = { kind: 'success', text: txt }; else { S.bar = { kind: 'success', text: txt }; S.sel.subs = new Set(); }
      draw();
    }
    function gsearch(q) {
      q = lc(String(q || '').trim()); if (!q) return;
      const w = W();
      const d = w.portal.devices.find(x => lc(x.name) === q) || w.portal.devices.find(x => lc(x.name).includes(q));
      if (d) return go('device', d.name);
      const sam = mailboxSams(w).find(s => s === q || s + '@mochi.local' === q || lc(person(w, s)).includes(q));
      if (sam) { go('mailboxes'); openMbx(sam); return; }
      const al = w.portal.alerts.find(x => lc(x.title).includes(q) || x.id === q);
      if (al) return go('alert', al.id);
      for (const k of ['from', 'dom', 'rcpt', 'subj']) S.pv['ex.' + k] = '';
      if (q.includes('@')) S.pv['ex.from'] = q; else if (reDom.test(q)) S.pv['ex.dom'] = q; else S.pv['ex.subj'] = q;
      S.exTab = 'all';
      go('explorer');
    }
    const exTid = () => S.exTab === 'clicks' ? 'exclk' : 'ex';

    const ACT = {
      eback() { if (!S.back.length) return; S.fwd.push({ r: S.r, a: S.a }); const p = S.back.pop(); go(p.r, p.a, { noHist: true }); },
      efwd() { if (!S.fwd.length) return; S.back.push({ r: S.r, a: S.a }); const p = S.fwd.pop(); go(p.r, p.a, { noHist: true }); },
      ereload: () => reload(),
      ehome: () => go('home'),
      refresh: () => reload(),
      waffle(_, b) { menu(b, [{ label: 'Microsoft Defender', icon: 'shield', run: () => go('home') }, { label: 'Exchange admin center', icon: 'exchange', run: () => go('mailboxes') }]); },
      navtoggle() { if (root.clientWidth <= 760) S.navx = !S.navx; else S.navc = !S.navc; draw(); },
      navgrp(g) { S.grpClosed[g] = !S.grpClosed[g]; draw(); },
      navexp(id) {
        const all = NAV.def.concat(NAV.eac).flatMap(x => x.group ? x.items : [x]), it = all.find(x => x.id === id); if (!it) return;
        if (navEl.offsetWidth < 100) { go(it.kids[0].go); return; }
        S.navOpen[id] = S.navOpen[id] === false; draw();
      },
      bardismiss() { S.bar = null; draw(); },
      flynote(_, b) { const f = flyFor(b); if (f) { f.note = null; draw(); } },
      flyclose(_, b) { const f = flyFor(b); if (f) closeFly(f); },
      // tables
      ck(tid, b) { const tr = b.closest('tr'); if (tr) toggleSel(tid, tr.dataset.k); },
      ckall(tid) { const T = S.tbl[tid]; if (!T) return; const s = S.sel[tid] = S.sel[tid] || new Set(); const all = T.keys.length && T.keys.every(k => s.has(k)); S.sel[tid] = all ? new Set() : new Set(T.keys); draw(); },
      sort(arg) { const [tid, k] = arg.split('|'); const cur = S.sort[tid]; S.sort[tid] = { k, dir: cur && cur.k === k ? -cur.dir : 1 }; draw(); },
      cols(tid) { openFly({ t: 'cols', tid }); },
      colsok(_, b) { const f = flyFor(b); const T = f && S.tbl[f.tid]; if (!T) return; S.hid[f.tid] = new Set(T.cols.filter((c, i) => i > 0 && !f.v['c_' + c.k]).map(c => c.k)); closeFly(f); },
      colsreset(_, b) { const f = flyFor(b); const T = f && S.tbl[f.tid]; if (!T) return; for (const c of T.cols) f.v['c_' + c.k] = !c.hide; draw(); },
      fmenu(arg, b) {
        const [page, k] = arg.split('|'); const F = (FILTERS[page] || []).find(x => x.k === k); if (!F) return;
        const cur = fget(page, k);
        menu(b, ['', ...F.opts].map(o => ({ label: o || 'Any', check: cur === o, run: () => { S.f[page] = Object.assign({}, S.f[page], { [k]: o }); draw(); } })));
      },
      freset(page) { S.f[page] = {}; draw(); },
      // alerts
      manage(arg) { const ids = arg === 'sel' ? [...(S.sel.alerts || [])] : [arg]; if (ids.length) openFly({ t: 'manage', ids }); },
      manageok(_, b) {
        const f = flyFor(b); if (!f) return; const w = W(); const st = f.v.status; let n = 0;
        for (const id of f.ids) { const a = alertById(w, id); if (a) { if (a.status !== st) n++; SEC.alertSet(w, a, st, 'gui'); } }
        changed(); popFly(f); S.sel.alerts = new Set();
        S.bar = { kind: 'success', text: n ? `${plural(n, 'alert')} updated. Status: ${st}.` : `No change: the status was already ${st}.` };
        draw();
      },
      godev(name) { go('device', name); },
      // devices
      devlisttab(t) { S.devListTab = t; draw(); },
      devtab(t) { S.devTab = t; draw(); },
      isolate() { const d = SEC.device(W(), S.a); if (d) openFly({ t: 'iso', dev: d.name, v: { type: 'full' } }); },
      release() { const d = SEC.device(W(), S.a); if (d) openFly({ t: 'rel', dev: d.name }); },
      isook(_, b) { const f = flyFor(b); if (!f || !(f.v.comment || '').trim()) return; const w = W(), d = SEC.device(w, f.dev); if (!d) return; SEC.isolate(w, d, true, 'gui'); changed(); f.done = true; f.ret = 'a|release|'; draw(); },
      relok(_, b) { const f = flyFor(b); if (!f || !(f.v.comment || '').trim()) return; const w = W(), d = SEC.device(w, f.dev); if (!d) return; SEC.isolate(w, d, false, 'gui'); changed(); f.done = true; f.ret = 'a|isolate|'; draw(); },
      devact(act) { const d = SEC.device(W(), S.a); if (d && DEVACT[act]) openFly({ t: 'devact', dev: d.name, act }); },
      devactok(_, b) { const f = flyFor(b); if (!f) return; if (!DEVACT[f.act].noComment && !(f.v.comment || '').trim()) return; f.done = true; draw(); }, // only isolation really changes anything
      devmore(_, b) {
        const d = SEC.device(W(), S.a); if (!d) return;
        menu(b, [{ label: 'Initiate Automated Investigation', icon: 'shieldScan', run: () => openFly({ t: 'devact', dev: d.name, act: 'air' }) },
          { label: 'Download force release from isolation script', icon: 'exportI', dis: true }, { label: 'Ask Defender Experts', icon: 'help', dis: true },
          { label: 'Manage tags', icon: 'flag', dis: true }, { label: 'Report device inaccuracy', icon: 'warn', dis: true }]);
      },
      // submissions
      subtab(t) { S.subTab = t; S.bar = null; if (t === 'user') SEC.read(W(), 'portal:submissions', 'gui'); draw(true); },
      markmenu(arg, b) {
        const f = flyFor(b);
        const ids = arg === 'list' ? [...(S.sel.subs || [])] : [arg.split('|')[1]];
        if (!ids.length) return;
        const w = W(), one = ids.length === 1 ? SEC.msg(w, ids[0]) : null;
        menu(b, [['phish', 'Phishing'], ['clean', 'No threats found'], ['spam', 'Spam']].map(([v, l]) => ({ label: l, check: one ? one.verdict === v : null, run: () => markAs(ids, v, f) })));
      },
      // explorer
      extab(t) { S.exTab = t; draw(); },
      exrun() { exRun(); draw(); },
      exclear() { for (const k of ['from', 'dom', 'rcpt', 'subj']) S.pv['ex.' + k] = ''; S.pv['ex.start'] = ymd(Date.now() - 6 * DAY); S.pv['ex.end'] = ymd(Date.now()); draw(); },
      takemenu(arg, b) {
        const ids = arg === 'list' ? [...(S.sel[exTid()] || [])] : [arg.split('|')[1]];
        if (!ids.length) return;
        menu(b, [{ label: 'Move to deleted items', icon: 'del', run: () => openFly({ t: 'take', ids, op: 'delete' }) }, { label: 'Move to inbox', icon: 'mail', run: () => openFly({ t: 'take', ids, op: 'inbox' }) }]);
      },
      takeok(_, b) {
        const f = flyFor(b); if (!f) return; const w = W();
        const op = f.v.op || f.op, list = f.ids.map(id => SEC.msg(w, id)).filter(Boolean);
        const todo = list.filter(m => op === 'delete' ? !m.deleted : m.deleted);
        if (op === 'delete') SEC.softDelete(w, list, 'gui'); else for (const m of list) SEC.restoreMsg(w, m, 'gui');
        changed();
        f.done = { op, changed: todo.length, skipped: list.length - todo.length };
        S.sel.ex = new Set(); S.sel.exclk = new Set();
        draw();
      },
      hdr(_, b) { const f = flyFor(b); if (f) { f.hdr = !f.hdr; draw(); } },
      hdrcopy(_, b) {
        const f = flyFor(b), m = f && SEC.msg(W(), f.mid); if (!m) return;
        const txt = SEC.msgHeaders(m, W());
        const ok = () => { const s = b.querySelector('span'); if (s) { s.textContent = 'Copied'; setTimeout(() => { if (s.isConnected) s.textContent = 'Copy message header'; }, 1400); } };
        try { navigator.clipboard.writeText(txt).then(ok, () => {}); } catch (e) { /* no clipboard */ }
      },
      mlink() { /* links in the email preview never open: hover them to see where they really go */ },
      // block list
      blocktab(t) { S.blockTab = t; SEC.read(W(), 'portal:block', 'gui'); draw(true); },
      blockadd() { openFly({ t: 'blockadd', v: { expire: 'Never' } }); },
      blockaddok(_, b) {
        const f = flyFor(b); if (!f) return;
        const lines = String(f.v.vals || '').split(/[\r\n,;]+/).map(s => s.trim().replace(/^@/, '')).filter(Boolean);
        if (!lines.length) { f.err = 'Enter at least one domain or email address.'; draw(); return; }
        if (lines.length > 20) { f.err = 'You can add up to 20 entries at a time.'; draw(); return; }
        const bad = lines.filter(s => !reEmail.test(s) && !reDom.test(s));
        if (bad.length) { f.err = `${bad.length === 1 ? 'This entry isn\'t' : 'These entries aren\'t'} a valid domain or email address: ${bad.join(', ')}`; draw(); return; }
        const w = W(), note = String(f.v.note || '').trim(), dup = []; let n = 0;
        for (const s of lines) { if (SEC.blockAdd(w, s, null, 'gui', note)) n++; else dup.push(s); }
        if (n) changed();
        popFly(f);
        S.bar = { kind: n ? 'success' : 'warning', text: `${n ? `${plural(n, 'entry', 'entries')} added to the block list.` : 'Nothing was added.'}${dup.length ? ` Already on the list: ${dup.join(', ')}.` : ''}` };
        draw();
      },
      blockdel() { const vals = [...(S.sel.block || [])]; if (vals.length) openFly({ t: 'blockdel', vals }); },
      blockdelok(_, b) {
        const f = flyFor(b); if (!f) return; const w = W();
        for (const v of f.vals) SEC.blockRemove(w, v, 'gui');
        changed(); popFly(f); S.sel.block = new Set();
        S.bar = { kind: 'success', text: `${plural(f.vals.length, 'entry', 'entries')} deleted from the block list.` };
        draw();
      },
      // mailboxes
      mbxtab(t, b) { const f = flyFor(b); if (!f) return; f.tab = t; if (t === 'general') SEC.read(W(), 'portal:rules:' + f.sam, 'gui'); draw(); },
      ruletog(id, b) {
        const w = W(), r = w.portal.rules.find(x => x.id === id); if (!r) return;
        SEC.ruleSet(w, r, { enabled: !r.enabled }, 'gui'); changed();
        const f = flyFor(b); if (f) f.note = { kind: 'success', text: `Rule "${r.name}" turned ${r.enabled ? 'on' : 'off'}.` };
        draw();
      },
      ruledel(id) { openFly({ t: 'ruledel', rid: id }); },
      ruledelok(_, b) {
        const f = flyFor(b); if (!f) return; const w = W(), r = w.portal.rules.find(x => x.id === f.rid);
        popFly(f);
        if (r) { SEC.ruleRemove(w, r, 'gui'); changed(); const mb = S.flys.find(x => x.t === 'mbx'); if (mb) mb.note = { kind: 'success', text: `Inbox rule "${r.name}" was deleted.` }; }
        draw();
      },
      trrun() { S.trRan = { from: S.pv['tr.from'] || '', to: S.pv['tr.to'] || '', range: S.pv['tr.range'] || '2' }; draw(); },
      gsearch() { gsearch(S.pv.gsearch); },
    };

    // ---------------- events ----------------
    root.addEventListener('pointerdown', e => { if (menuEl && !menuEl.contains(e.target) && !(menuAnchor && menuAnchor.contains(e.target))) closeMenu(); });
    root.addEventListener('click', e => {
      const t = e.target;
      if (menuEl && menuEl.contains(t)) return;
      actSrc = t; setTimeout(() => { actSrc = null; });
      const a = t.closest('[data-act]');
      if (a && root.contains(a)) {
        if (a.disabled || a.getAttribute('aria-disabled') === 'true') return;
        const fn = ACT[a.dataset.act]; if (fn) { e.preventDefault(); fn(a.dataset.arg, a, e); }
        return;
      }
      const g = t.closest('[data-go]');
      if (g) { e.preventDefault(); const p = g.dataset.go, i = p.indexOf('/'); go(i < 0 ? p : p.slice(0, i), i < 0 ? '' : p.slice(i + 1)); return; }
      const tr = t.closest('tr[data-tr]');
      if (tr) {
        const tid = tr.dataset.tr, k = tr.dataset.k, T = S.tbl[tid]; if (!T) return;
        S.rowf[tid] = k;
        if (T.open) T.open(k); else if (T.check) toggleSel(tid, k);
      }
    });
    root.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.pv) S.pv[t.dataset.pv] = t.value;
      if (t.dataset.v) {
        const f = flyFor(t); if (!f) return;
        f.v[t.dataset.v] = t.type === 'checkbox' ? t.checked : t.value;
        const box = t.closest('[data-fid]');
        if (box) box.querySelectorAll('[data-need]').forEach(btn => { btn.disabled = !String(f.v[btn.dataset.need] || '').trim(); });
      }
    });
    root.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.pv) S.pv[t.dataset.pv] = t.value;
      if (t.dataset.v) { const f = flyFor(t); if (f) { f.v[t.dataset.v] = t.type === 'checkbox' ? t.checked : t.value; if (f.t === 'take' && t.dataset.v === 'op') { delete f.v.name; draw(); } } }
    });
    root.addEventListener('keydown', e => {
      const t = e.target;
      if (e.key === 'Escape') {
        if (menuEl) { e.preventDefault(); closeMenu(true); return; }
        if (t.dataset && t.dataset.q && t.value) { e.preventDefault(); t.value = ''; S.pv['q|' + t.dataset.q] = ''; S.q[t.dataset.q] = ''; draw(); return; }
        if (S.flys.length) { e.preventDefault(); closeFly(S.flys[S.flys.length - 1]); return; }
        if (S.navx) { e.preventDefault(); S.navx = false; draw(); return; }
        return;
      }
      if (e.key === 'F5') { e.preventDefault(); reload(); return; }
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); ACT.eback(); return; }
      if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); ACT.efwd(); return; }
      if (e.key === 'Enter' && t.tagName === 'INPUT') {
        if (t.dataset.q) { e.preventDefault(); S.q[t.dataset.q] = t.value; draw(); return; }
        if (t.dataset.enter && ACT[t.dataset.enter]) { e.preventDefault(); ACT[t.dataset.enter](); return; }
      }
      if ((e.key === ' ' || e.key === 'Enter') && t.matches && t.matches('[role=checkbox],[role=link]')) {
        e.preventDefault(); const tgt = t.closest('[data-act]') || t; tgt.click(); return;
      }
      const tr = t.closest && t.closest('tr[data-tr]');
      if (tr && t === tr) {
        const tid = tr.dataset.tr, k = tr.dataset.k, T = S.tbl[tid]; if (!T) return;
        const i = T.keys.indexOf(k);
        const mv = j => { j = Math.max(0, Math.min(T.keys.length - 1, j)); const nk = T.keys[j]; S.rowf[tid] = nk; const n = [...tr.parentElement.children].find(x => x.dataset.k === nk); if (n) { tr.tabIndex = -1; n.tabIndex = 0; n.focus(); } };
        if (e.key === 'ArrowDown') { e.preventDefault(); mv(i + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); mv(i - 1); }
        else if (e.key === 'Home') { e.preventDefault(); mv(0); }
        else if (e.key === 'End') { e.preventDefault(); mv(T.keys.length - 1); }
        else if (e.key === 'Enter') { e.preventDefault(); if (T.open) T.open(k); else if (T.check) toggleSel(tid, k); }
        else if (e.key === ' ') { e.preventDefault(); if (T.check) toggleSel(tid, k); }
        else if (e.key === 'Delete' && T.del) { e.preventDefault(); const s = [...(S.sel[tid] || [])]; T.del(s.length ? s : [k]); }
        else if ((e.ctrlKey || e.metaKey) && lc(e.key) === 'a' && T.check) { e.preventDefault(); S.sel[tid] = new Set(T.keys); draw(); }
      }
    });

    function route(arg) {
      const s = String(arg).replace(/^\/+/, ''), i = s.indexOf('/');
      const p = lc(i < 0 ? s : s.slice(0, i)), x = i < 0 ? '' : s.slice(i + 1);
      const map = { home: 'home', alerts: 'alerts', alert: 'alert', devices: 'devices', device: 'device', machines: 'devices', submissions: 'submissions', explorer: 'explorer', threatexplorer: 'explorer', block: 'block', tabl: 'block', mailboxes: 'mailboxes', trace: 'trace', messagetrace: 'trace' };
      const r = map[p] || 'home';
      if ((r === 'alerts' || r === 'alert') && x) return go('alert', x);
      if ((r === 'devices' || r === 'device') && x) return go('device', x);
      if (r === 'mailboxes' && x) { go('mailboxes'); openMbx(x); return; }
      go(r);
    }

    return {
      render() { closeMenu(); draw(); },
      closeDialogs() { closeMenu(); S.flys = []; S.navx = false; host.innerHTML = ''; host.classList.remove('on'); hideBubble(); },
      onOpen(arg) {
        if (arg) route(arg);
        else if (!S.r) go('home');
        else draw();
      },
    };
  }

  window.APPS_EXTRA.portal = {
    title: 'Mochi Security Center',
    short: 'Security Center',
    icon: '<svg viewBox="0 0 32 32"><path d="M16 2.6c3.9 2.7 7.7 3.9 11.6 4V15c0 7-4.6 11.7-11.6 14.4C9 26.7 4.4 22 4.4 15V6.6c3.9-.1 7.7-1.3 11.6-4z" fill="#1a73d9"/><path d="M16 2.6c3.9 2.7 7.7 3.9 11.6 4V15c0 7-4.6 11.7-11.6 14.4z" fill="#0f5fc4"/><path d="M16 2.6v26.8C9 26.7 4.4 22 4.4 15V6.6c3.9-.1 7.7-1.3 11.6-4z" fill="#4cc2ff" opacity=".55"/><path d="M11 16.2l3.4 3.4 6.8-7.2" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    size: [0.86, 0.88],
    kind: 'Website',
    keywords: ['security center', 'mochi security center', 'defender', 'microsoft defender', 'defender xdr', 'security.mochi.local', 'email', 'phishing', 'phish', 'portal', 'explorer', 'threat explorer', 'devices', 'isolate', 'alerts', 'submissions', 'reported', 'block list', 'tenant allow/block', 'exchange admin center', 'eac', 'mailboxes', 'inbox rules', 'message trace'],
    desktop: true,
    mount,
  };
})();
