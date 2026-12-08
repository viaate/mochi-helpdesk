// settings.js: the Windows 11 Settings app on a coworker's PC (24H2, light theme).
// Apps > Installed apps works fully (uninstall through SEC.uninstall); Apps > Startup toggles call SEC.setStartup.
// onOpen(arg): 'apps' (Installed apps) | 'startup' (Apps > Startup) | 'home' | any nav page id below ('system', 'update', ...).
// Looks are logged with SEC.pcRead: 'apps' when Installed apps is shown, 'startup' when Apps > Startup is shown, 'printq' when a print queue is open.
// Bluetooth & devices > Printers & scanners lists the PC's printers; Open print queue shows the jobs (SEC.jobCancel / jobPause).
// Windows Update (chapter 16): on PCs that report to WSUS (window.WSUS, js/wsus.js) it is live: check for updates, pause/resume,
// Update history > Uninstall updates, Advanced options (active hours, configured update policies), and System > Troubleshoot >
// Other troubleshooters > Windows Update. Reads 'pc:<PC>:updates' when the update pages are shown. DC01 keeps the simple page.
(function () {
  'use strict';
  window.APPS_EXTRA = window.APPS_EXTRA || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s ?? '').toLowerCase();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const S16 = b => `<svg viewBox="0 0 16 16" aria-hidden="true">${b}</svg>`;
  const L = b => S16(`<g fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${b}</g>`);

  // ---------------- icons ----------------
  const NI = { // colorful nav icons, like the real ones
    home: S16('<path d="M2.2 7.4L8 2.4l5.8 5V13a1 1 0 0 1-1 1H3.2a1 1 0 0 1-1-1z" fill="#f7b543"/><path d="M1.6 7.6L8 2l6.4 5.6" fill="none" stroke="#c9742a" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><rect x="6.4" y="9.4" width="3.2" height="4.6" rx=".5" fill="#c9742a"/>'),
    system: S16('<rect x="1.5" y="2.5" width="13" height="8.6" rx="1.2" fill="#3c8de0"/><rect x="2.6" y="3.6" width="10.8" height="6.4" rx=".5" fill="#9fd0ff"/><path d="M6 13.6h4M8 11.1v2.5" stroke="#3c6a99" stroke-width="1.3" stroke-linecap="round"/>'),
    bt: S16('<rect x="1" y="1" width="14" height="14" rx="3.5" fill="#2f78c8"/><path d="M5.2 5.4l5.2 5L8 12.6V3.4l2.4 2.2-5.2 5" fill="none" stroke="#fff" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"/>'),
    net: S16('<path d="M8 1.4L14.6 8 8 14.6 1.4 8z" fill="#5aa2ea"/><path d="M8 1.4L14.6 8H8z" fill="#2f78c8"/><path d="M8 8h6.6L8 14.6z" fill="#7bb7f2"/>'),
    pers: S16('<path d="M12 1.6l2.4 2.4-6.8 6.8-2.4-2.4z" fill="#f2a33a"/><path d="M5.1 8.5l2.4 2.4c-.5 2.1-2.1 3.3-4.7 3.3.1-2.8 1.2-5.2 2.3-5.7z" fill="#d56a2a"/>'),
    apps: S16('<rect x="1.6" y="1.6" width="5.4" height="5.4" rx="1.1" fill="#5c87b8"/><rect x="1.6" y="9" width="5.4" height="5.4" rx="1.1" fill="#5c87b8"/><rect x="9" y="9" width="5.4" height="5.4" rx="1.1" fill="#5c87b8"/><rect x="9.6" y="1.2" width="5" height="5" rx="1.1" fill="#3a6aa5" transform="rotate(45 12.1 3.7)"/>'),
    accounts: S16('<circle cx="8" cy="5" r="3" fill="#38a95b"/><path d="M2.4 14.2c.5-3.3 2.8-5 5.6-5s5.1 1.7 5.6 5z" fill="#2a8b49"/>'),
    time: S16('<circle cx="7" cy="7" r="5.8" fill="#3c8de0"/><path d="M1.4 7h11.2M7 1.2c-2 2.6-2 9 0 11.6M7 1.2c2 2.6 2 9 0 11.6" stroke="#cfe6ff" stroke-width=".8" fill="none"/><circle cx="11.6" cy="11.6" r="3.6" fill="#fff" stroke="#2f6fb5" stroke-width="1.1"/><path d="M11.6 9.8v1.9l1.2.8" stroke="#2f6fb5" stroke-width="1" fill="none" stroke-linecap="round"/>'),
    gaming: S16('<path d="M4.6 4.4h6.8c1.8 0 3 1.6 3.3 4.4.3 2.6-.6 3.8-1.7 3.8-1.3 0-1.9-1.7-2.7-1.7H5.7c-.8 0-1.4 1.7-2.7 1.7-1.1 0-2-1.2-1.7-3.8.3-2.8 1.5-4.4 3.3-4.4z" fill="#6c7480"/><path d="M4.8 6.6v2.4M3.6 7.8H6" stroke="#fff" stroke-width="1" stroke-linecap="round"/><circle cx="11" cy="7.2" r=".7" fill="#fff"/><circle cx="12.2" cy="8.4" r=".7" fill="#fff"/>'),
    access: S16('<circle cx="8" cy="8" r="6.6" fill="#2f78c8"/><circle cx="8" cy="4.7" r="1.2" fill="#fff"/><path d="M4.5 6.8h7M8 6.8v3l-1.8 3M8 9.8l1.8 3" stroke="#fff" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    privacy: S16('<path d="M8 1.4l5.6 2v4.3c0 3.3-2.3 5.8-5.6 6.9-3.3-1.1-5.6-3.6-5.6-6.9V3.4z" fill="#7a8694"/><path d="M8 1.4v13.2c3.3-1.1 5.6-3.6 5.6-6.9V3.4z" fill="#5f6b78"/>'),
    update: S16('<path d="M13.1 7.2A5.2 5.2 0 0 0 3.9 4.4M2.9 8.8a5.2 5.2 0 0 0 9.2 2.8" stroke="#2f78c8" stroke-width="1.7" fill="none" stroke-linecap="round"/><path d="M3.6 1.6v3.2h3.2M12.4 14.4v-3.2H9.2" stroke="#2f78c8" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
  };
  const I = { // monochrome line icons used on cards
    search: L('<circle cx="6.8" cy="6.8" r="4.6"/><path d="M10.2 10.2L14 14"/>'),
    back: L('<path d="M13.5 8h-11M6.5 4L2.5 8l4 4"/>'),
    menu: L('<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/>'),
    chevR: L('<path d="M6.2 3.8L10.4 8l-4.2 4.2"/>'),
    chevD: L('<path d="M4.2 6.2L8 10l3.8-3.8"/>'),
    more: S16('<circle cx="3.5" cy="8" r="1" fill="currentColor"/><circle cx="8" cy="8" r="1" fill="currentColor"/><circle cx="12.5" cy="8" r="1" fill="currentColor"/>'),
    check: L('<path d="M3.2 8.4l3 3 6.6-7.2"/>'),
    list: L('<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/>'),
    grid: L('<rect x="2" y="2" width="5" height="5" rx=".8"/><rect x="9" y="2" width="5" height="5" rx=".8"/><rect x="2" y="9" width="5" height="5" rx=".8"/><rect x="9" y="9" width="5" height="5" rx=".8"/>'),
    tiles: L('<rect x="2" y="2" width="12" height="5" rx=".8"/><rect x="2" y="9" width="12" height="5" rx=".8"/>'),
    installed: L('<path d="M2.5 3.5h11M2.5 8h11M2.5 12.5h7"/><path d="M12 10.5v4M10 12.5l2 2 2-2"/>'),
    advanced: L('<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M5 6h6M5 9h6M5 12h3"/>'),
    defaults: L('<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M5.5 8.2l1.8 1.8 3.6-3.6"/>'),
    maps: L('<path d="M2 4l4-1.5 4 1.5 4-1.5v9.5L10 13.5 6 12l-4 1.5z"/><path d="M6 2.5V12M10 4v9.5"/>'),
    optional: L('<rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><path d="M11.5 9v5M9 11.5h5"/>'),
    web: L('<rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M1.5 6h13M4 4.5h.1M6 4.5h.1"/>'),
    video: L('<rect x="1.5" y="3.5" width="9.5" height="9" rx="1.5"/><path d="M11 7l3.5-2v6L11 9"/>'),
    startup: L('<path d="M2.4 12A6 6 0 1 1 13.6 12"/><path d="M8 9.6l2.7-3"/><circle cx="8" cy="9.9" r=".9"/>'),
    display: L('<rect x="1.5" y="2.5" width="13" height="8.5" rx="1"/><path d="M6 13.5h4M8 11v2.5"/>'),
    sound: L('<path d="M2 6h2.5L8 3v10l-3.5-3H2z"/><path d="M10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.8a6 6 0 0 1 0 8.4"/>'),
    bell: L('<path d="M4 11.5V7a4 4 0 0 1 8 0v4.5l1.2 1.2H2.8z"/><path d="M6.5 13.5a1.5 1.5 0 0 0 3 0"/>'),
    focus: L('<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="3"/><circle cx="8" cy="8" r=".6"/>'),
    power: L('<path d="M8 1.8v6"/><path d="M4.6 4a5.5 5.5 0 1 0 6.8 0"/>'),
    storage: L('<rect x="2" y="4" width="12" height="8" rx="1.5"/><path d="M4.5 9.5h.1M7 9.5h4"/>'),
    share: L('<circle cx="4" cy="8" r="1.8"/><circle cx="12" cy="4" r="1.8"/><circle cx="12" cy="12" r="1.8"/><path d="M5.6 7.2l4.8-2.4M5.6 8.8l4.8 2.4"/>'),
    multi: L('<rect x="1.5" y="2.5" width="6" height="11" rx="1"/><rect x="8.5" y="2.5" width="6" height="5" rx="1"/><rect x="8.5" y="8.5" width="6" height="5" rx="1"/>'),
    key: L('<circle cx="5" cy="8" r="2.8"/><path d="M7.8 8h6.4M12 8v2.5M14 8v1.8"/>'),
    wrench: L('<path d="M13.5 4.5a3.4 3.4 0 0 1-4.6 3.2L4 12.6a1.3 1.3 0 0 1-1.8-1.8l4.9-4.9a3.4 3.4 0 0 1 4.2-4.6L9.4 3.2l.4 1.8 1.8.4z"/>'),
    recovery: L('<path d="M3 8a5 5 0 1 0 1.5-3.6"/><path d="M3 2.5v2.6h2.6"/>'),
    project: L('<rect x="1.5" y="3" width="13" height="8.5" rx="1"/><path d="M5 14h6"/><path d="M6 7.2h4M8.5 5.6L10 7.2 8.5 8.8"/>'),
    remote: L('<rect x="1.5" y="2.5" width="13" height="8.5" rx="1"/><path d="M6 13.5h4M5.5 6.8h5M8.5 5l2 1.8-2 1.8"/>'),
    clip: L('<rect x="3" y="2.5" width="10" height="12" rx="1.2"/><path d="M6 2.5V1.8h4v.7M5.5 7h5M5.5 10h5"/>'),
    info: L('<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4"/><circle cx="8" cy="4.9" r=".6"/>'),
    device: L('<rect x="2" y="3" width="8" height="10" rx="1"/><rect x="11" y="6" width="3" height="7" rx=".8"/>'),
    printer: L('<path d="M4 6V2.5h8V6"/><rect x="1.5" y="6" width="13" height="5.5" rx="1"/><path d="M4 9.5h8v4H4z"/>'),
    phone: L('<rect x="4.5" y="1.5" width="7" height="13" rx="1.5"/><path d="M7 12.5h2"/>'),
    camera: L('<rect x="1.5" y="4" width="13" height="9" rx="1.5"/><circle cx="8" cy="8.5" r="2.5"/><path d="M5.5 4l1-1.5h3l1 1.5"/>'),
    mouse: L('<rect x="4" y="1.5" width="8" height="13" rx="4"/><path d="M8 1.5V6"/>'),
    pen: L('<path d="M11.5 2l2.5 2.5-8 8L3 13l.5-3z"/>'),
    usb: L('<path d="M8 1.5v11M8 14.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"/><path d="M8 9.5L5 7.5V5.5M8 8l3-2V4.5"/><rect x="4.2" y="4.2" width="1.6" height="1.6"/><circle cx="11" cy="4" r=".9"/>'),
    autoplay: L('<circle cx="8" cy="8" r="6.2"/><path d="M6.5 5.5v5L10.5 8z"/>'),
    ethernet: L('<rect x="2.5" y="2" width="11" height="9" rx="1"/><path d="M5 11v2.5h6V11M5.5 5h5M5.5 7.5h5"/>'),
    vpn: L('<path d="M8 1.6l5 1.8v4.1c0 3-2.1 5.3-5 6.3-2.9-1-5-3.3-5-6.3V3.4z"/><path d="M6 8h4M8 6v4"/>'),
    proxy: L('<circle cx="8" cy="8" r="6.2"/><path d="M1.8 8h12.4M8 1.8c-2.2 2.8-2.2 9.6 0 12.4M8 1.8c2.2 2.8 2.2 9.6 0 12.4"/>'),
    globe: L('<circle cx="8" cy="8" r="6.2"/><path d="M1.8 8h12.4M8 1.8c-2.2 2.8-2.2 9.6 0 12.4M8 1.8c2.2 2.8 2.2 9.6 0 12.4"/>'),
    brush: L('<path d="M12 2l2 2-6.5 6.5-2-2z"/><path d="M5.5 8.5l2 2c-.4 2-1.9 3-4.5 3 .1-2.5 1.2-4.6 2.5-5z"/>'),
    palette: L('<path d="M8 1.8a6.2 6.2 0 0 0 0 12.4c1 0 1.4-.7 1.1-1.5-.4-.9.2-1.9 1.2-1.9h1.6a2.3 2.3 0 0 0 2.3-2.3C14.2 4.9 11.4 1.8 8 1.8z"/><circle cx="5" cy="7" r=".8"/><circle cx="7.5" cy="4.6" r=".8"/><circle cx="10.6" cy="5.4" r=".8"/>'),
    lock: L('<rect x="3" y="7" width="10" height="7" rx="1.2"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/>'),
    keyboard: L('<rect x="1.5" y="4" width="13" height="8" rx="1"/><path d="M4 6.5h.1M6.5 6.5h.1M9 6.5h.1M11.5 6.5h.1M4.5 9.5h7"/>'),
    taskbar: L('<rect x="1.5" y="2.5" width="13" height="11" rx="1.2"/><path d="M1.5 10.5h13M5.5 12h.1M8 12h.1M10.5 12h.1"/>'),
    font: L('<path d="M2.5 13.5L6.5 2.5h1l4 11M4 9.5h6"/><path d="M11 13.5h3"/>'),
    user: L('<circle cx="8" cy="5.5" r="2.8"/><path d="M2.8 14c.5-3 2.6-4.6 5.2-4.6s4.7 1.6 5.2 4.6"/>'),
    mail: L('<rect x="1.5" y="3.5" width="13" height="9" rx="1.2"/><path d="M2 4.5l6 4.5 6-4.5"/>'),
    signin: L('<circle cx="6" cy="6" r="3"/><path d="M1.8 14c.4-2.8 2-4.3 4.2-4.3"/><path d="M10 9.5h4.5M12 7.5l2.5 2-2.5 2"/>'),
    work: L('<rect x="1.5" y="4.5" width="13" height="9" rx="1.2"/><path d="M5.5 4.5V3a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5M1.5 8.5h13"/>'),
    users: L('<circle cx="6" cy="5.5" r="2.3"/><path d="M1.8 13.5c.4-2.6 2.1-4 4.2-4s3.8 1.4 4.2 4"/><circle cx="11.4" cy="6" r="1.8"/><path d="M11.2 9.6c1.7 0 3 1.1 3.3 3.2"/>'),
    backup: L('<path d="M4.5 12.5a3 3 0 0 1-.4-6 4.2 4.2 0 0 1 8 .9 2.6 2.6 0 0 1-.1 5.1"/><path d="M8 8v6M6 10l2-2 2 2"/>'),
    clock: L('<circle cx="8" cy="8" r="6.2"/><path d="M8 4.5V8l2.4 1.6"/>'),
    lang: L('<path d="M2 3.5h7M5.5 2v1.5M3.5 3.5c.5 2.5 2.2 4.4 4.5 5.5M7.5 3.5c-.5 2.6-2.4 4.6-5.5 6"/><path d="M8.5 14l3-7 3 7M9.5 12h4"/>'),
    mic: L('<rect x="5.5" y="1.5" width="5" height="8" rx="2.5"/><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5"/>'),
    game: L('<path d="M4.6 4.4h6.8c1.8 0 3 1.6 3.3 4.4.3 2.6-.6 3.8-1.7 3.8-1.3 0-1.9-1.7-2.7-1.7H5.7c-.8 0-1.4 1.7-2.7 1.7-1.1 0-2-1.2-1.7-3.8.3-2.8 1.5-4.4 3.3-4.4z"/>'),
    capture: L('<rect x="1.5" y="3.5" width="13" height="9" rx="1.5"/><circle cx="8" cy="8" r="2.2"/>'),
    text: L('<path d="M3 4V2.5h10V4M8 2.5v11M6 13.5h4"/>'),
    eye: L('<path d="M1.6 8s2.4-4.4 6.4-4.4S14.4 8 14.4 8s-2.4 4.4-6.4 4.4S1.6 8 1.6 8z"/><circle cx="8" cy="8" r="2"/>'),
    shield: L('<path d="M8 1.6l5 1.8v4.1c0 3-2.1 5.3-5 6.3-2.9-1-5-3.3-5-6.3V3.4z"/>'),
    find: L('<circle cx="8" cy="7" r="3"/><path d="M8 14s-5-4.3-5-7.5a5 5 0 0 1 10 0C13 9.7 8 14 8 14z"/>'),
    dev: L('<path d="M5 4.5L1.5 8 5 11.5M11 4.5L14.5 8 11 11.5M9.5 2.5l-3 11"/>'),
    location: L('<path d="M8 14s-5-4.3-5-7.5a5 5 0 0 1 10 0C13 9.7 8 14 8 14z"/><circle cx="8" cy="6.5" r="1.8"/>'),
    history: L('<path d="M2.7 8.6A5.4 5.4 0 1 0 4.2 4.2"/><path d="M2.4 2.6v2.3h2.3"/><path d="M8 5v3.3l2.1 1.3"/>'),
    pause: L('<circle cx="8" cy="8" r="6.2"/><path d="M6.5 5.5v5M9.5 5.5v5"/>'),
    gear: L('<circle cx="8" cy="8" r="2.1"/><path d="M6.9 1.6h2.2l.4 1.8 1.3.6 1.6-1 1.5 1.5-1 1.6.6 1.3 1.8.4v2.2l-1.8.4-.6 1.3 1 1.6-1.5 1.5-1.6-1-1.3.6-.4 1.8H6.9l-.4-1.8-1.3-.6-1.6 1-1.5-1.5 1-1.6-.6-1.3-1.8-.4V6.9l1.8-.4.6-1.3-1-1.6 1.5-1.5 1.6 1 1.3-.6z"/>'),
    insider: L('<path d="M8 1.5l1.9 4 4.4.5-3.3 3 .9 4.4L8 11.2 4.1 13.4l.9-4.4-3.3-3 4.4-.5z"/>'),
    heart: L('<path d="M8 13.5S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5z"/>'),
  };
  const AVATAR = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#dfe3ea"/><circle cx="32" cy="25" r="11" fill="#8a94a6"/><path d="M13 52c3.4-9.6 10.6-14 19-14s15.6 4.4 19 14a28 28 0 0 1-38 0z" fill="#8a94a6"/></svg>';
  const PC_IMG = '<svg viewBox="0 0 120 84" aria-hidden="true"><rect x="6" y="4" width="108" height="64" rx="5" fill="#1c1c1c"/><rect x="10" y="8" width="100" height="56" rx="2" fill="#4a90e2"/><path d="M10 50c18-14 34-6 50-18s34-6 50-14v46H10z" fill="#1f6fd6" opacity=".8"/><path d="M10 58c22-10 44-4 100-22v28H10z" fill="#0b4fbf" opacity=".8"/><rect x="48" y="68" width="24" height="8" fill="#9aa3ad"/><rect x="36" y="76" width="48" height="4" rx="2" fill="#b6bec7"/></svg>';
  const APP_ICON = '<svg viewBox="0 0 32 32"><path d="M13.6 2.5h4.8l.8 3.6 2.4 1 3.1-2 3.4 3.4-2 3.1 1 2.4 3.6.8v4.8l-3.6.8-1 2.4 2 3.1-3.4 3.4-3.1-2-2.4 1-.8 3.6h-4.8l-.8-3.6-2.4-1-3.1 2-3.4-3.4 2-3.1-1-2.4-3.6-.8v-4.8l3.6-.8 1-2.4-2-3.1 3.4-3.4 3.1 2 2.4-1z" fill="#5b6c80"/><path d="M13.6 2.5h4.8l.8 3.6 2.4 1 3.1-2 3.4 3.4-2 3.1 1 2.4 3.6.8v2.4H2.3v-2.4l3.6-.8 1-2.4-2-3.1 3.4-3.4 3.1 2 2.4-1z" fill="#73859a"/><circle cx="16" cy="16" r="5.6" fill="#eef3f8"/><circle cx="16" cy="16" r="3.2" fill="#2f7fd1"/></svg>';

  // icons for installed apps (a letter tile is the fallback)
  const TILE_COLORS = ['#0f6cbd', '#8764b8', '#107c41', '#c50f1f', '#ca5010', '#038387', '#5c2e91', '#486860'];
  function appIcon(a) {
    const n = lc(a.name);
    const sv = b => `<svg viewBox="0 0 32 32" aria-hidden="true">${b}</svg>`;
    if (n.includes('edge')) return sv('<path d="M29 19c0-7-5.6-14.5-13.4-14.5C8.8 4.5 3.7 9.4 3.3 15.2 5.4 11 9.5 9.5 13.1 9.5c5.7 0 10.1 3.6 10.1 8 0 2.4-1.7 3.8-4.2 3.8-2.6 0-4.2-1.1-4.2-1.1s.8 5.3 7.4 5.3C25.3 25.5 29 23.2 29 19z" fill="#1d9bd9"/><path d="M3.3 15.2C2.9 22.6 9 29.5 16.8 29.5c3 0 5.7-1 7.8-2.5-8.2 1.7-14.5-3.4-14.5-9.3 0-2.9 1.5-5.3 4.2-6.7-5.9-.4-10.4 1.8-11 4.2z" fill="#36c26a"/>');
    if (n.includes('onedrive')) return sv('<path d="M8.6 25.5a6 6 0 0 1-.8-12 8.6 8.6 0 0 1 16.4 2 5 5 0 0 1 .6 10z" fill="#1673d6"/>');
    if (n.includes('teams')) return sv('<rect x="3" y="6" width="18" height="20" rx="3" fill="#5b5fc7"/><path d="M8 11h8M12 11v10" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="25" cy="10" r="3.4" fill="#7b83eb"/><rect x="21" y="14.5" width="9" height="10" rx="3" fill="#7b83eb"/>');
    if (n.includes('microsoft 365') || n.includes('office')) return sv('<path d="M6 8.5L18 3l8 3.5v19L18 29 6 23.5z" fill="#d83b01"/><path d="M18 3l8 3.5v19L18 29z" fill="#ea5d1b"/><path d="M11 12l7-3v14l-7-3z" fill="#fff" opacity=".9"/>');
    if (n.includes('realtek')) return sv('<rect x="3" y="3" width="26" height="26" rx="5" fill="#f08a24"/><path d="M8 13h4l5-4.5v15L12 19H8z" fill="#fff"/><path d="M21 12a5.5 5.5 0 0 1 0 8" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>');
    if (n.includes('kitchen')) return sv('<rect x="3" y="5" width="26" height="18" rx="2.5" fill="#e0679a"/><rect x="6" y="8" width="20" height="12" rx="1" fill="#fff"/><path d="M9 11.5h9M9 15h13M9 18h6" stroke="#e0679a" stroke-width="1.6"/><path d="M12 27h8" stroke="#6b5a64" stroke-width="2.4" stroke-linecap="round"/>');
    if (n.includes('canva')) return sv('<circle cx="16" cy="16" r="13" fill="#19b3c9"/><path d="M21.2 20.6a6.2 6.2 0 1 1-.4-9.6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>');
    if (n.includes('vlc')) return sv('<path d="M12.6 4h6.8l6.4 21H6.2z" fill="#f48b00"/><path d="M10.2 12.5h11.6M8.3 18.8h15.4" stroke="#fff" stroke-width="2.4"/><rect x="4" y="25" width="24" height="3.5" rx="1.2" fill="#f48b00"/>');
    if (n.includes('gimp')) return sv('<rect x="3" y="3" width="26" height="26" rx="6" fill="#6b5d4f"/><circle cx="16" cy="17" r="7.5" fill="#f2e7d6"/><circle cx="13.4" cy="15.6" r="1.5" fill="#3b3128"/><circle cx="18.6" cy="15.6" r="1.5" fill="#3b3128"/><path d="M13 20.4q3 2.2 6 0" stroke="#3b3128" stroke-width="1.4" fill="none"/>');
    if (n.includes('fontz')) return sv('<rect x="3" y="3" width="26" height="26" rx="5" fill="#d9489f"/><path d="M11.5 24V8.5h10M11.5 16h8" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="square"/>');
    const c = TILE_COLORS[hash(a.name) % TILE_COLORS.length];
    return sv(`<rect x="3" y="3" width="26" height="26" rx="5" fill="${c}"/><text x="16" y="21.5" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="14" font-weight="600" fill="#fff">${esc((a.name || '?').trim()[0].toUpperCase())}</text>`);
  }

  // ---------------- pages ----------------
  const NAV = [['home', 'Home'], ['system', 'System'], ['bt', 'Bluetooth & devices'], ['net', 'Network & internet'], ['pers', 'Personalization'], ['apps', 'Apps'], ['accounts', 'Accounts'],
    ['time', 'Time & language'], ['gaming', 'Gaming'], ['access', 'Accessibility'], ['privacy', 'Privacy & security'], ['update', 'Windows Update']];
  const NAVNAME = Object.fromEntries(NAV);
  // rows on the simple pages: [icon, title, description, target page (optional)]
  const ROWS = {
    system: [['display', 'Display', 'Monitors, brightness, night light, display profile'], ['sound', 'Sound', 'Volume levels, output, input, sound devices'], ['bell', 'Notifications', 'Alerts from apps and system, do not disturb'],
      ['focus', 'Focus', 'Reduce distractions'], ['power', 'Power', 'Screen and sleep, power mode'], ['storage', 'Storage', 'Storage space, drives, configuration rules'], ['share', 'Nearby sharing', 'Discoverability, received files location'],
      ['multi', 'Multitasking', 'Snap windows, desktops, task switching'], ['dev', 'For developers', 'These settings are intended for development use only'], ['key', 'Activation', 'Activation state, subscriptions, product key'],
      ['wrench', 'Troubleshoot', 'Recommended troubleshooters, preferences, history', 'system/troubleshoot'], ['recovery', 'Recovery', 'Reset, advanced startup, go back'], ['project', 'Projecting to this PC', 'Permissions, pairing PIN, discoverability'],
      ['remote', 'Remote Desktop', 'Remote Desktop users, connection permissions'], ['clip', 'Clipboard', 'Cut and copy history, sync, clear'], ['info', 'About', 'Device specifications, rename PC, Windows specifications', 'system/about']],
    bt: [['device', 'Devices', 'Mouse, keyboard, pen, audio, displays and docks, other devices'], ['printer', 'Printers & scanners', 'Preferences, troubleshoot', 'bt/printers'], ['phone', 'Mobile devices', 'Instantly access your mobile devices from your PC'],
      ['camera', 'Cameras', 'Connected cameras, default image settings'], ['mouse', 'Mouse', 'Buttons, mouse pointer speed, scrolling'], ['pen', 'Pen & Windows Ink', 'Right-handed or left-handed, pen button shortcuts, handwriting'],
      ['autoplay', 'AutoPlay', 'Defaults for removable drives and memory cards'], ['usb', 'USB', 'Notifications, USB battery saver']],
    net: [['ethernet', 'Ethernet', 'Authentication, IP and DNS settings, metered network'], ['vpn', 'VPN', 'Add, connect, manage'], ['proxy', 'Proxy', 'Proxy server for Wi-Fi and Ethernet connections'],
      ['phone', 'Dial-up', 'Set up a dial-up internet connection'], ['gear', 'Advanced network settings', 'View all network adapters, network reset']],
    pers: [['palette', 'Background', 'Images, solid color, slideshow'], ['brush', 'Colors', 'Accent color, transparency effects, color theme'], ['brush', 'Themes', 'Install, create, manage'],
      ['lock', 'Lock screen', 'Lock screen images, apps, animations'], ['keyboard', 'Text input', 'Touch keyboard, voice typing, emoji and more, input method editor'], ['multi', 'Start', 'Recent apps and items, folders'],
      ['taskbar', 'Taskbar', 'Taskbar behaviors, system pins'], ['font', 'Fonts', 'Install, manage'], ['device', 'Device usage', 'Select all the ways you plan to use your device to get personalized tips, ads, and recommendations within Microsoft experiences']],
    accounts: [['user', 'Your info', 'Profile photo'], ['mail', 'Email & accounts', 'Accounts used by email, calendar, and contacts'], ['signin', 'Sign-in options', 'Windows Hello, security key, password, dynamic lock'],
      ['work', 'Access work or school', 'Organization resources like email, apps, and network'], ['users', 'Other users', 'Device access, work or school users'], ['backup', 'Windows backup', 'Back up your files, apps, preferences to restore them across devices']],
    time: [['clock', 'Date & time', 'Time zones, automatic clock settings, calendar display'], ['lang', 'Language & region', 'Windows and some apps format dates and time based on your region'],
      ['keyboard', 'Typing', 'Touch keyboard, text suggestions, preferences'], ['mic', 'Speech', 'Speech language, microphone setup, voices']],
    gaming: [['game', 'Game Bar', 'Controller and keyboard shortcuts'], ['capture', 'Captures', 'Save location, recording preferences'], ['game', 'Game Mode', 'Optimize your PC for play']],
    access: [['text', 'Text size', 'Text size throughout Windows and your apps'], ['eye', 'Visual effects', 'Scroll bars, transparency, animations, notification timeout'], ['mouse', 'Mouse pointer and touch', 'Mouse pointer color, size'],
      ['text', 'Text cursor', 'Text cursor indicator, thickness'], ['search', 'Magnifier', 'Zoom level, zoom increment'], ['palette', 'Color filters', 'Colorblindness filters, grayscale, inverted'],
      ['brush', 'Contrast themes', 'Color themes for low vision, light sensitivity'], ['sound', 'Narrator', 'Voice, verbosity, keyboard, braille']],
    privacy: [['shield', 'Windows Security', 'Antivirus, browser, firewall, and network protection for your device', '#winsec'], ['find', 'Find my device', 'Track your device if you think you\'ve lost it'],
      ['dev', 'For developers', 'These settings are intended for development use only'], ['gear', 'General', 'Advertising ID, local content, app launches, settings suggestion, productivity tools'],
      ['mic', 'Speech', 'Online speech recognition for dictation and other voice-based interactions'], ['history', 'Activity history', 'Options for getting more from your activity history across devices and accounts'],
      ['search', 'Search permissions', 'SafeSearch, cloud content search, search history'], ['location', 'Location', 'Location services, location history'], ['camera', 'Camera', 'Camera access, app permissions']],
  };
  const APPS_CARDS = [['installed', 'Installed apps', 'Uninstall and manage apps on your PC', 'apps/installed'], ['advanced', 'Advanced app settings', 'Choose where to get apps, archive apps, uninstall updates', 'apps/advanced'],
    ['defaults', 'Default apps', 'Defaults for file and link types, other defaults', 'apps/defaults'], ['maps', 'Offline maps', 'Downloads, storage location, map updates', 'apps/maps'],
    ['optional', 'Optional features', 'Extra functionality for your device', 'apps/optional'], ['web', 'Apps for websites', 'Websites that can open in an app instead of a browser', 'apps/websites'],
    ['video', 'Video playback', 'Video adjustments, HDR streaming, battery options', 'apps/video'], ['startup', 'Startup', 'Apps that start automatically when you sign in', 'apps/startup']];
  const SUBNAME = { 'apps/installed': 'Installed apps', 'apps/advanced': 'Advanced app settings', 'apps/defaults': 'Default apps', 'apps/maps': 'Offline maps', 'apps/optional': 'Optional features',
    'apps/websites': 'Apps for websites', 'apps/video': 'Video playback', 'apps/startup': 'Startup', 'system/about': 'About', 'bt/printers': 'Printers & scanners', 'bt/printer': 'Printers & scanners',
    'update/history': 'Update history', 'update/uninstall': 'Uninstall updates', 'update/advanced': 'Advanced options', 'update/policies': 'Configured update policies',
    'system/troubleshoot': 'Troubleshoot', 'system/troubleshoot/other': 'Other troubleshooters' };
  // three-level pages: the middle crumb
  const PARENT = { 'update/uninstall': 'update/history', 'update/policies': 'update/advanced', 'system/troubleshoot/other': 'system/troubleshoot' };
  const SORTS = [['name', 'Name (A to Z)'], ['namez', 'Name (Z to A)'], ['date', 'Install date'], ['sizeL', 'Size (Large to small)'], ['sizeS', 'Size (Small to large)']];
  const IMPACT = { High: 'High impact', Medium: 'Medium impact', Low: 'Low impact', None: 'No impact', 'Not measured': 'Not measured' };
  const parseSize = s => { const m = /([\d.]+)\s*(KB|MB|GB)/i.exec(s || ''); return m ? +m[1] * { KB: 1 / 1024, MB: 1, GB: 1024 }[m[2].toUpperCase()] : 0; };
  const parseDate = s => { const m = /(\d+)\/(\d+)\/(\d+)/.exec(s || ''); return m ? new Date(+m[3], +m[1] - 1, +m[2]).getTime() : 0; };

  function mount(root, ctx) {
    const W = () => ctx.world();
    const getPc = () => { try { return (ctx.pc && ctx.pc()) || null; } catch (e) { return null; } };
    const S = { page: 'home', hist: [], aq: '', sort: 'name', filter: 'All drives', view: 'list', ssort: 'name', busy: new Map(), navOpen: false, upd: { busy: false, last: Date.now() - 47 * 60000 }, first: true, prn: null, pq: null, pqSel: null };

    root.innerHTML = `<div class="st">
      <aside class="st-side">
        <div class="st-bar"><button class="st-ib st-back" aria-label="Back" title="Back" disabled>${I.back}</button><button class="st-ib st-ham" aria-label="Navigation" title="Navigation">${I.menu}</button></div>
        <div class="st-prof"><i class="st-av">${AVATAR}</i><div><b></b><span></span></div></div>
        <div class="st-findw"><label class="st-find"><input type="text" placeholder="Find a setting" aria-label="Find a setting" spellcheck="false" autocomplete="off"><i>${I.search}</i></label><div class="st-sugg" role="listbox" hidden></div></div>
        <nav class="st-nav" aria-label="Settings">${NAV.map(([k, l]) => `<button class="st-ni" data-nav="${k}"><i>${NI[k]}</i><span>${esc(l)}</span></button>`).join('')}</nav>
      </aside>
      <main class="st-main"><div class="st-mbar"><button class="st-ib st-back" aria-label="Back" title="Back" disabled>${I.back}</button><button class="st-ib st-ham2" aria-label="Open Navigation" title="Open Navigation">${I.menu}</button><span>Settings</span></div><div class="st-scroll"><div class="st-pg"></div></div></main>
    </div>`;
    const stEl = root.querySelector('.st'), pgEl = root.querySelector('.st-pg'), scEl = root.querySelector('.st-scroll'), findIn = root.querySelector('.st-find input'), sugg = root.querySelector('.st-sugg');

    // ---------------- helpers ----------------
    const userObj = pc => (window.AD && AD.user ? AD.user(W(), pc.user) : null);
    const top = p => p.split('/')[0];
    const card = (icon, title, desc, go, right) => `<${go ? 'button' : 'div'} class="st-card${go ? ' st-click' : ''}"${go ? ` data-go="${esc(go)}"` : ''}><i class="st-ci">${I[icon] || I.gear}</i><span class="st-ct"><b>${esc(title)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</span>${right || ''}${go ? `<i class="st-chev">${I.chevR}</i>` : ''}</${go ? 'button' : 'div'}>`;
    const toggle = (on, attrs) => `<span class="st-tgw"><span class="st-tgl">${on ? 'On' : 'Off'}</span><button class="st-tog${on ? ' on' : ''}" role="switch" aria-checked="${on}" ${attrs || ''}><i></i></button></span>`;
    const h1 = p => {
      const sub = SUBNAME[p];
      if (!sub) return `<h1 class="st-h1">${esc(NAVNAME[top(p)] || '')}</h1>`;
      const mid = PARENT[p] ? `<button class="st-bcp" data-go="${PARENT[p]}">${esc(SUBNAME[PARENT[p]])}</button><i>${I.chevR}</i>` : '';
      return `<h1 class="st-h1 st-bc"><button class="st-bcp" data-go="${top(p)}">${esc(NAVNAME[top(p)])}</button><i>${I.chevR}</i>${mid}<span>${esc(sub)}</span></h1>`;
    };
    const fmtTime = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

    function go(p, opt) {
      opt = opt || {};
      if (!NAVNAME[top(p)]) p = 'home';
      closeFly();
      if (p !== S.page && opt.hist !== false) { S.hist.push(S.page); if (S.hist.length > 40) S.hist.shift(); }
      if (p !== S.page) { S.aq = ''; S.ts = null; S.upd.got = null; }
      S.page = p; S.navOpen = false;
      render(true);
      scEl.scrollTop = 0;
      looked();
    }
    function looked() {
      if (!getPc()) return;
      if (S.page === 'apps/installed') SEC.pcRead(W(), ctx.machine, 'apps', 'gui');
      if (S.page === 'apps/startup') SEC.pcRead(W(), ctx.machine, 'startup', 'gui');
      if (S.page === 'update' || S.page === 'update/history' || S.page === 'update/uninstall') { const WS = WSL(); if (WS) WS.pcLook(W(), ctx.machine, 'gui'); }
    }
    function render(full) {
      const pc = getPc();
      const u = pc ? userObj(pc) : null;
      root.querySelector('.st-prof b').textContent = pc ? ((u && (u.display || u.name)) || pc.user) : 'Administrator';
      root.querySelector('.st-prof span').textContent = pc ? `MOCHI\\${pc.user}` : 'MOCHI\\Administrator';
      root.querySelectorAll('.st-ni').forEach(b => { const on = b.dataset.nav === top(S.page); b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
      root.querySelectorAll('.st-back').forEach(b => { b.disabled = !S.hist.length; });
      stEl.classList.toggle('st-navopen', S.navOpen);
      const keep = !full && document.activeElement && pgEl.contains(document.activeElement) ? document.activeElement.className : null;
      const scroll = scEl.scrollTop;
      pgEl.innerHTML = pc ? page(pc) : `${h1(S.page)}<p class="st-p">Settings can't read this computer right now.</p>`;
      if (S.pq) pqRender();
      if (!full) scEl.scrollTop = scroll;
      if (keep && /st-asearch/.test(keep)) { const i = pgEl.querySelector('.st-asearch input'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    }

    function page(pc) {
      const p = S.page;
      if (p === 'home') return pgHome(pc);
      if (p === 'apps') return h1(p) + `<div class="st-cards">${APPS_CARDS.map(c => card(c[0], c[1], c[2], c[3])).join('')}</div>`;
      if (p === 'apps/installed') return pgInstalled(pc);
      if (p === 'apps/startup') return pgStartup(pc);
      if (p === 'system/about') return pgAbout(pc);
      if (p === 'bt/printers') return pgPrinters(pc);
      if (p === 'bt/printer') return pgPrinter(pc);
      if (p === 'update') { const WS = WSL(); return WS ? pgUpdateLive(WS) : pgUpdate(); }
      if (p.startsWith('update/')) return pgUpdateSub(p);
      if (p === 'system/troubleshoot' || p === 'system/troubleshoot/other') return pgTroubleshoot(p);
      if (p.startsWith('apps/')) return pgAppsSub(p);
      return pgSimple(pc, p);
    }
    function hero(pc, extra) {
      return `<div class="st-hero"><div class="st-hpc"><i class="st-himg">${PC_IMG}</i><div><b>${esc(pc.name)}</b><span>${esc(pc.model || '')}</span><button class="st-lnk" data-act="rename">Rename</button></div></div>${extra || ''}</div>`;
    }
    function pgHome(pc) {
      const tiles = `<div class="st-htiles"><div class="st-htile"><i>${I.ethernet}</i><div><b>Ethernet</b><span>Connected</span></div></div><button class="st-htile" data-go="update"><i>${NI.update}</i><div><b>Windows Update</b><span>${esc(wuTileSub())}</span></div></button></div>`;
      return h1('home') + hero(pc, tiles) + `<div class="st-sec"><h2>Recommended settings</h2><p class="st-sub">Recent and commonly used settings</p><div class="st-cards">
          ${card('installed', 'Installed apps', '', 'apps/installed')}${card('startup', 'Startup apps', '', 'apps/startup')}${card('display', 'Display', '')}</div></div>
        <div class="st-sec"><h2>Personalize your device</h2><div class="st-cards">${card('palette', 'Color mode', '', null, '<span class="st-val">Light</span>')}${card('brush', 'Browse more backgrounds, colors, and themes', '')}</div></div>`;
    }
    function pgSimple(pc, p) {
      let pre = '';
      if (p === 'system') pre = hero(pc, `<div class="st-htiles"><button class="st-htile" data-go="update"><i>${NI.update}</i><div><b>Windows Update</b><span>${esc(wuTileSub())}</span></div></button></div>`);
      if (p === 'bt') pre = `<div class="st-cards st-mb">${card('device', 'Bluetooth', 'Discoverable as "' + pc.name + '"', null, toggle(true, 'data-cos="1"'))}</div>`;
      if (p === 'net') pre = `<div class="st-netcard"><i>${I.ethernet}</i><div><b>Ethernet</b><span>Connected</span></div><span class="st-val">Domain network &middot; mochi.local</span></div>`;
      if (p === 'accounts') { const u = userObj(pc); pre = `<div class="st-acct"><i class="st-av big">${AVATAR}</i><div><b>${esc((u && (u.display || u.name)) || pc.user)}</b><span>MOCHI\\${esc(pc.user)}</span><span>Administrator</span></div></div>`; }
      if (p === 'privacy') return h1(p) + `<h2 class="st-h2">Security</h2><div class="st-cards">${ROWS.privacy.slice(0, 3).map(r => rowCard(r)).join('')}</div><h2 class="st-h2">Windows permissions</h2><div class="st-cards">${ROWS.privacy.slice(3, 7).map(r => rowCard(r)).join('')}</div><h2 class="st-h2">App permissions</h2><div class="st-cards">${ROWS.privacy.slice(7).map(r => rowCard(r)).join('')}</div>`;
      return h1(p) + pre + `<div class="st-cards">${(ROWS[p] || []).map(r => rowCard(r)).join('')}</div>`;
    }
    const rowCard = r => card(r[0], r[1], r[2], r[3] || ('#none:' + r[1]));
    function pgAbout(pc) {
      const ip = (window.SEC && SEC.IP && SEC.IP[pc.name]) || '';
      const kv = rows => `<dl class="st-kv">${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`;
      return h1('system/about') + `<div class="st-hero st-hero2"><div class="st-hpc"><i class="st-himg">${PC_IMG}</i><div><b>${esc(pc.name)}</b><span>${esc(pc.model || '')}</span></div></div><button class="st-btn" data-act="rename">Rename this PC</button></div>
        <div class="st-blk"><div class="st-blkh"><i>${I.info}</i><b>Device specifications</b><button class="st-btn" data-act="copy">Copy</button></div>${kv([['Device name', pc.name], ['Processor', '11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz   2.42 GHz'], ['Installed RAM', `${pc.ram || 16}.0 GB (${((pc.ram || 16) * 0.98).toFixed(1)} GB usable)`],
          ['Device ID', 'A3F1C2D4-7B6E-4F0A-9C1D-' + (hash(pc.name) % 1e12).toString(16).toUpperCase().padStart(12, '0')], ['Product ID', '00330-80000-00000-AA' + (hash(pc.name) % 900 + 100)], ['System type', '64-bit operating system, x64-based processor'], ['Pen and touch', 'No pen or touch input is available for this display']])}
          <p class="st-rel">Related links <button class="st-lnk">Domain or workgroup</button> <button class="st-lnk">System protection</button> <button class="st-lnk">Advanced system settings</button></p></div>
        <div class="st-blk"><div class="st-blkh"><i>${NI.system}</i><b>Windows specifications</b><button class="st-btn" data-act="copy">Copy</button></div>${kv([['Edition', pc.os || 'Windows 11 Pro'], ['Version', '24H2'], ['Installed on', '3/9/2026'], ['OS build', pc.build || '26100.2605'], ['Experience', 'Windows Feature Experience Pack 1000.26100.36.0']])}</div>
        ${ip ? `<p class="st-p st-dim">IPv4 address: ${esc(ip)} &middot; Domain: mochi.local</p>` : ''}`;
    }
    function pgUpdate() {
      const u = S.upd;
      return h1('update') + `<div class="st-wu"><i class="st-wui${u.busy ? ' spin' : ''}">${NI.update}${u.busy ? '' : `<span class="st-wuok">${I.check}</span>`}</i><div><b>${u.busy ? 'Checking for updates...' : 'You\'re up to date'}</b><span>${u.busy ? 'This might take a moment.' : 'Last checked: Today, ' + esc(fmtTime(u.last))}</span></div>
          <button class="st-btn st-acc" data-act="checkupd"${u.busy ? ' disabled' : ''}>Check for updates</button></div>
        <div class="st-cards st-mb">${card('update', 'Get the latest updates as soon as they\'re available', 'Be among the first to get the latest non-security updates, fixes, and improvements as they roll out.', null, toggle(false, 'data-cos="1"'))}</div>
        <h2 class="st-h2">More options</h2><div class="st-cards">${card('pause', 'Pause updates', '', null, '<span class="st-btn st-drop">Pause for 1 week <i>' + I.chevD + '</i></span>')}${card('history', 'Update history', '', '#none:history')}
          ${card('gear', 'Advanced options', 'Delivery optimization, optional updates, active hours, other update settings', '#none:adv')}${card('insider', 'Windows Insider Program', 'Get preview builds of Windows to share feedback on new features and updates', '#none:insider')}</div>
        <p class="st-p st-dim st-foot">Windows Update is committed to helping reduce carbon emissions. <button class="st-lnk">Learn more</button></p>`;
    }

    // ---------------- Windows Update on PCs that report to WSUS (chapter 16, js/wsus.js) ----------------
    // WSL() is window.WSUS when this PC is a WSUS client (coworker PCs), else null (DC01 keeps the simple page).
    function WSL() { const WS = window.WSUS, w = W(); return WS && w && getPc() && WS.client(w, ctx.machine) ? WS : null; }
    const fmtDay = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; };
    const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
    const whenText = t => sameDay(t, Date.now()) ? 'Today, ' + fmtTime(t) : sameDay(t, Date.now() - 86400000) ? 'Yesterday, ' + fmtTime(t) : fmtDay(t) + ', ' + fmtTime(t);
    function wuTileSub() {
      const WS = WSL(); if (!WS) return 'Last checked: ' + fmtTime(S.upd.last);
      const v = WS.pcView(W(), ctx.machine);
      return !v.reporting ? 'Attention needed' : v.paused ? 'Updates paused' : 'Last checked: ' + whenText(v.client.last);
    }
    const WU_X = S16('<path d="M8 3.6v5.6M8 11.8v.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>');
    const wuCat = u => u.driver ? 'Driver Updates' : u.cls === 'Definition Updates' ? 'Definition Updates' : u.cls === 'Update Rollups' ? 'Other Updates' : 'Quality Updates';
    const wuLi = (title, sub, right) => `<div class="st-wuli"><div><b title="${esc(title)}">${esc(title)}</b><span>${esc(sub)}</span></div>${right || ''}</div>`;
    function pgUpdateLive(WS) {
      const v = WS.pcView(W(), ctx.machine), u = S.upd;
      let cls = '', badge = I.check, title, sub, btns;
      if (u.busy) { title = 'Checking for updates...'; sub = 'This might take a moment.'; btns = '<button class="st-btn st-acc" disabled>Check for updates</button>'; }
      else if (!v.reporting) {
        cls = ' st-wuerr'; badge = WU_X; title = 'There were some problems installing updates';
        sub = 'We\'ll try again later. If you keep seeing this and want to search the web or contact support for information, this may help: (0x80070422)';
        btns = '<button class="st-btn st-acc" data-act="checkupd">Retry</button><button class="st-btn" data-go="system/troubleshoot/other">Troubleshoot</button>';
      } else if (v.paused) { cls = ' st-wupz'; badge = I.pause; title = 'Updates are paused'; sub = `Updates will resume on ${fmtDay(v.paused)}`; btns = '<button class="st-btn st-acc" data-act="wuresume">Resume updates</button>'; }
      else if (v.pending.length) { title = 'Restart required'; sub = `Your device will restart outside active hours (${v.active}).`; btns = '<button class="st-btn st-acc" data-act="wurestart">Restart now</button>'; }
      else { title = 'You\'re up to date'; sub = 'Last checked: ' + whenText(v.client.last); btns = '<button class="st-btn st-acc" data-act="checkupd">Check for updates</button>'; }
      const got = !u.busy && u.got && u.got.length ? `<div class="st-wures" role="status"><b>Installed just now</b><ul>${u.got.map(t => `<li>${esc(t)}</li>`).join('')}</ul><span>${esc(ctx.machine)} restarted to finish installing.</span></div>` : '';
      const pend = !u.busy && v.pending.length ? `<div class="st-wul st-wupend">${v.pending.map(x => wuLi(x.title, 'Pending restart')).join('')}</div>` : '';
      return h1('update') + `<div class="st-wu${cls}"><i class="st-wui${u.busy ? ' spin' : ''}">${NI.update}${u.busy ? '' : `<span class="st-wuok">${badge}</span>`}</i><div><b>${esc(title)}</b><span${!v.reporting && !u.busy ? ' class="st-wuerrt"' : ''}>${esc(sub)}</span></div><div class="st-wubtns">${btns}</div></div>
        <p class="st-wuorg"><i>${I.info}</i><span>*Some update settings are managed by your organization.</span> <button class="st-lnk" data-go="update/policies">View configured update policies</button></p>${got}${pend}
        <div class="st-cards st-mb">${card('update', 'Get the latest updates as soon as they\'re available', 'Be among the first to get the latest non-security updates, fixes, and improvements as they roll out.', null, toggle(false, 'data-cos="1"'))}</div>
        <h2 class="st-h2">More options</h2><div class="st-cards">${card('pause', 'Pause updates', v.paused ? `Paused until ${fmtDay(v.paused)}` : '', null, `<button class="st-btn st-drop" data-dd="wupause">${v.paused ? 'Pause for longer' : 'Pause for 1 week'} <i>${I.chevD}</i></button>`)}${card('history', 'Update history', '', 'update/history')}
          ${card('gear', 'Advanced options', 'Delivery optimization, optional updates, active hours, other update settings', 'update/advanced')}${card('insider', 'Windows Insider Program', 'Get preview builds of Windows to share feedback on new features and updates', '#none:insider')}</div>
        <p class="st-p st-dim st-foot">Windows Update is committed to helping reduce carbon emissions. <button class="st-lnk">Learn more</button></p>`;
    }
    function pgUpdateSub(p) {
      const WS = WSL(), w = W(), v = WS ? WS.pcView(w, ctx.machine) : null;
      if (p === 'update/history') {
        const items = v ? v.history.map(h => ({ cat: wuCat(h.u), title: h.u.title, t: h.t }))
          : window.WSUS && w ? window.WSUS.serverFixes(w).map(f => ({ cat: 'Quality Updates', title: `${f.desc} for Microsoft server operating system version 24H2 for x64-based Systems (${f.kb})`, t: f.t })) : [];
        const secs = ['Quality Updates', 'Driver Updates', 'Definition Updates', 'Other Updates'].map(c => [c, items.filter(i => i.cat === c)]).filter(x => x[1].length);
        return h1(p) + (secs.length ? secs.map(([c, list]) => `<h2 class="st-wuh">${esc(c)} (${list.length})</h2><div class="st-wul">${list.map(i => wuLi(i.title, 'Successfully installed on ' + fmtDay(i.t))).join('')}</div>`).join('') : '<p class="st-wuempty">No updates have been installed yet.</p>') +
          `<h2 class="st-h2">Related settings</h2><div class="st-cards">${card('installed', 'Uninstall updates', '', 'update/uninstall')}${card('recovery', 'Recovery', 'If you\'re having problems with your PC, resetting it or going back might help', '#none:recovery')}</div>`;
      }
      if (p === 'update/uninstall') {
        const list = v ? v.removable : [];
        return h1(p) + (list.length ? `<div class="st-wul">${list.map(u => wuLi(u.title, 'Microsoft Windows · Installed on ' + fmtDay(v.client.installed[u.id]), `<button class="st-btn" data-wuun="${esc(u.id)}" aria-label="Uninstall ${esc(u.title)}">Uninstall</button>`)).join('')}</div>`
          : '<p class="st-wuempty">There are no updates you can uninstall on this PC.</p>');
      }
      if (p === 'update/advanced') {
        const act = v ? v.active : '8:00 AM to 5:00 PM';
        return h1(p) + `<div class="st-cards">${card('update', 'Receive updates for other Microsoft products', 'Get Microsoft Office and other updates together with Windows updates', null, toggle(true, 'data-cos="1"'))}
          ${card('update', 'Get me up to date', 'Restart as soon as possible (even during active hours) to finish updating', null, toggle(false, 'data-cos="1"'))}
          ${card('update', 'Download updates over metered connections', 'Data charges may apply', null, toggle(false, 'data-cos="1"'))}
          ${card('bell', 'Notify me when a restart is required to finish updating', 'Show notification when your device requires a restart to finish updating', null, toggle(false, 'data-cos="1"'))}
          ${card('clock', 'Active hours', 'We won\'t restart your device during these hours', null, v ? `<button class="st-btn st-drop" data-dd="wuactive">${esc(act)} <i>${I.chevD}</i></button>` : `<span class="st-val">${esc(act)}</span>`)}</div>
          <h2 class="st-h2">Additional options</h2><div class="st-cards">${card('optional', 'Optional updates', 'Feature, quality, and driver updates', '#none:optional')}${card('share', 'Delivery Optimization', 'Bandwidth limits for updates, downloads from other devices', '#none:do')}
          ${card('recovery', 'Recovery', 'Reset, advanced startup, go back', '#none:recovery')}${card('gear', 'Configured update policies', '', 'update/policies')}</div>`;
      }
      if (p === 'update/policies') {
        const pol = v ? [['Specify intranet Microsoft update service location', 'http://DC01.mochi.local:8530'], ['Configure Automatic Updates', '4 - Auto download and schedule the install'],
          ['Automatic Updates detection frequency', 'Every 22 hours'], ['Do not connect to any Windows Update Internet locations', 'Enabled']] : [];
        return h1(p) + (pol.length ? `<p class="st-p">Policies set on your device. Your organization (Group Policy from DC01) set these, so you can't change them here.</p><div class="st-wul st-wupol">${pol.map(([a, b]) => `<div class="st-wuli"><div><b>${esc(a)}</b><span class="st-mono">${esc(b)}</span><span>Type: Group Policy</span></div></div>`).join('')}</div>`
          : '<p class="st-wuempty">No update policies are set on this device.</p>');
      }
      return h1(p);
    }
    const TROUBLE = [['inet', 'globe', 'Network and Internet', 'most'], ['audio', 'sound', 'Audio', 'most'], ['printer', 'printer', 'Printer', 'most'], ['wu', 'recovery', 'Windows Update', 'most'],
      ['camera', 'camera', 'Camera', 'other'], ['netad', 'ethernet', 'Network Adapter', 'other'], ['compat', 'advanced', 'Program Compatibility Troubleshooter', 'other'], ['video', 'video', 'Video Playback', 'other']];
    function pgTroubleshoot(p) {
      if (p === 'system/troubleshoot') return h1(p) + `<div class="st-cards">${card('wrench', 'Recommended troubleshooter preferences', '', null, '<span class="st-val">Ask me before running</span>')}${card('history', 'Recommended troubleshooter history', '', '#none:tshist')}${card('wrench', 'Other troubleshooters', '', 'system/troubleshoot/other')}</div>`;
      const t = S.ts, tn = t && TROUBLE.find(x => x[0] === t.id);
      const res = tn ? `<div class="st-wures" role="status"><b>${esc(tn[2])} troubleshooter</b>${t.found.length ? `<ul>${t.found.map(f => `<li class="${f.fixed ? 'ok' : 'no'}">${esc(f.what)}: <b>${f.fixed ? 'Fixed' : 'Not fixed'}</b>. ${esc(f.how)}</li>`).join('')}</ul>` : '<span>Troubleshooting couldn\'t identify the problem.</span>'}</div>` : '';
      const row = x => card(x[1], x[2], '', null, `<button class="st-btn" data-trun="${x[0]}">Run</button>`);
      return h1(p) + res + `<h2 class="st-h2">Most frequent</h2><div class="st-cards">${TROUBLE.filter(x => x[3] === 'most').map(row).join('')}</div><h2 class="st-h2">Other</h2><div class="st-cards">${TROUBLE.filter(x => x[3] === 'other').map(row).join('')}</div>`;
    }
    function runTroubleshooter(id) {
      const WS = WSL(); let found = [];
      if (id === 'wu' && WS) { found = WS.pcTroubleshoot(W(), ctx.machine, 'gui').found; if (found.some(f => f.fixed)) ctx.changed(); }
      S.ts = { id, found }; render();
    }
    function wuCheckNow() {
      const WS = WSL(); if (!WS || S.upd.busy) return false;
      const r = WS.pcCheck(W(), ctx.machine, 'gui');
      ctx.changed();
      S.upd.got = r && r.got ? r.got.map(id => (WS.upd(W(), id) || {}).title).filter(Boolean) : null;
      S.upd.busy = true; render();
      setTimeout(() => { S.upd.busy = false; S.upd.last = Date.now(); if (S.page === 'update') render(); }, 2600);
      return true;
    }
    function wuUninstallFly(btn) {
      const WS = WSL(); if (!WS) return;
      const u = WS.upd(W(), btn.dataset.wuun); if (!u) return;
      closeFly();
      const el = document.createElement('div'); el.className = 'st-fly'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Uninstall update');
      el.innerHTML = `<p><b>${esc(u.kb ? 'KB' + u.kb : u.title)}</b></p><p>This update will be uninstalled. ${esc(ctx.machine)} will restart to finish.</p><div class="st-flyb"><button class="st-btn st-acc" data-yes="1">Uninstall</button></div>`;
      placeAt(el, btn, true);
      FLY = { el, anchor: btn }; btn.classList.add('open');
      el.querySelector('[data-yes]').addEventListener('click', () => {
        closeFly();
        if (WS.pcUninstall(W(), ctx.machine, u.id, 'gui')) { ctx.changed(); if (ctx.toast) ctx.toast(`${u.kb ? 'KB' + u.kb : 'The update'} was uninstalled. ${ctx.machine} restarted.`); }
        render();
      });
      el.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeFly(true); } });
      el.querySelector('[data-yes]').focus();
    }
    function pgAppsSub(p) {
      const body = {
        'apps/advanced': `<div class="st-cards">${card('advanced', 'Choose where to get apps', 'Installing apps only from Microsoft Store helps protect your device.', null, '<span class="st-btn st-drop">Anywhere <i>' + I.chevD + '</i></span>')}${card('optional', 'Share across devices', '', '#none:share')}${card('storage', 'Archive apps', '', '#none:archive')}${card('dev', 'App execution aliases', '', '#none:alias')}</div>`,
        'apps/defaults': `<p class="st-p">Set a default for a file type or link type</p><div class="st-cards">${['Microsoft Edge', 'Media Player', 'Photos', 'Notepad', 'Paint'].map(n => card('web', n, '', '#none:' + n)).join('')}</div>`,
        'apps/maps': `<div class="st-cards">${card('maps', 'Maps', 'Download maps to search for places and get directions even when you\'re not connected to the internet', null, '<span class="st-btn">Download maps</span>')}${card('storage', 'Storage location', '', null, '<span class="st-btn st-drop">Local Disk (C:) <i>' + I.chevD + '</i></span>')}</div>`,
        'apps/optional': `<div class="st-cards">${card('optional', 'Add an optional feature', '', null, '<span class="st-btn">View features</span>')}${card('history', 'See optional features history', '', '#none:ofh')}</div><h2 class="st-h2">Added features</h2><div class="st-cards">${['Notepad (system)', 'OpenSSH Client', 'Print Management', 'Windows Media Player Legacy', 'WordPad'].map(n => card('optional', n, '', null, '')).join('')}</div>`,
        'apps/websites': `<p class="st-p">Some apps can open websites. You can choose which apps can do this.</p><p class="st-p st-dim">No apps found.</p>`,
        'apps/video': `<div class="st-cards">${card('video', 'Automatically process video to enhance it', 'Depends on your device hardware', null, toggle(true, 'data-cos="1"'))}${card('eye', 'Use HDR', '', null, '<span class="st-val">Not supported</span>')}</div>`,
      }[p] || '';
      return h1(p) + body;
    }


    // ----- Bluetooth & devices > Printers & scanners -----
    const PRN_IMG = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="8" y="3" width="16" height="9" rx="1" fill="#fff" stroke="#6b7280"/><rect x="3" y="11" width="26" height="12" rx="2.5" fill="#5b6b82"/><rect x="3" y="11" width="26" height="4" rx="2" fill="#7387a3"/><rect x="8" y="19" width="16" height="10" rx="1" fill="#fff" stroke="#6b7280"/><path d="M11 23h10M11 26h7" stroke="#9aa3b2"/><circle cx="25" cy="15.5" r="1.2" fill="#6ee7a8"/></svg>';
    const spoolOk = pc => !!(window.SEC && SEC.spoolerOn && SEC.spoolerOn(pc));
    const prnState = (pc, pr) => !spoolOk(pc) ? 'Offline' : pr.queue.some(j => j.stuck && j.status !== 'Deleting') ? 'Error' : pr.queue.length ? `${pr.queue.length} document${pr.queue.length > 1 ? 's' : ''} in queue` : 'Idle';
    function pgPrinters(pc) {
      const list = SEC.printersOf(pc);
      return h1('bt/printers') + `<div class="st-cards st-mb">${card('printer', 'Add a printer or scanner', '', null, '<span class="st-btn">Add device</span>')}</div>
        ${spoolOk(pc) ? `<div class="st-cards">${list.map(pr => `<button class="st-card st-click st-prn" data-prn="${esc(pr.id)}"><i class="st-pi">${PRN_IMG}</i><span class="st-ct"><b>${esc(pr.name)}</b><small>${esc(prnState(pc, pr))}${pr.def ? ' &middot; Default' : ''}</small></span><i class="st-chev">${I.chevR}</i></button>`).join('')}</div>`
          : '<p class="st-p">We can\'t show your printers right now. The <b>Print Spooler</b> service isn\'t running. Start it in the Services app, then come back.</p>'}
        <h2 class="st-h2">Printer preferences</h2><div class="st-cards">${card('printer', 'Let Windows manage my default printer', 'When this is on, Windows sets the default printer to the one you used most recently at your current location', null, toggle(false, 'data-cos="1"'))}${card('usb', 'Download drivers and device software over metered connections', 'Data charges may apply', null, toggle(false, 'data-cos="1"'))}</div>`;
    }
    function pgPrinter(pc) {
      const pr = S.prn && SEC.printerBy(pc, S.prn);
      if (!pr || !spoolOk(pc)) { S.page = 'bt/printers'; return pgPrinters(pc); }
      const st = prnState(pc, pr);
      return `<h1 class="st-h1 st-bc"><button class="st-bcp" data-go="bt">Bluetooth &amp; devices</button><i>${I.chevR}</i><button class="st-bcp" data-go="bt/printers">Printers &amp; scanners</button><i>${I.chevR}</i><span>${esc(pr.name)}</span></h1>
        <div class="st-hero st-hero2"><div class="st-hpc"><i class="st-himg">${PRN_IMG}</i><div><b>${esc(pr.name)}</b><span>Printer status: ${esc(st)}</span></div></div><button class="st-btn" data-act="pqopen">Open print queue</button></div>
        <h2 class="st-h2">Printer settings</h2><div class="st-cards">${card('printer', 'Set as default', '', null, `<span class="st-val">${pr.def ? 'Default' : ''}</span>`)}${card('advanced', 'Print test page', '', null, '<span class="st-btn">Print</span>')}${card('wrench', 'Run the troubleshooter', '', null, '<span class="st-btn">Run</span>')}
          ${card('info', 'Printer properties', `Model: ${pr.model}, port ${pr.port}`)}${card('device', 'Location', pr.where || '')}</div>`;
    }
    // The print queue window (like the Windows 11 print queue app), drawn over Settings.
    function pqRender() {
      const old = root.querySelector('.st-pq'); if (old) old.remove();
      const pc = getPc(); if (!S.pq || !pc) return;
      const pr = SEC.printerBy(pc, S.pq); if (!pr) { S.pq = null; return; }
      const on = spoolOk(pc), j = pr.queue.find(x => x.id === S.pqSel) || null;
      const t = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      const box = document.createElement('div'); box.className = 'st-pq';
      box.innerHTML = `<div class="st-pqw" role="dialog" aria-label="${esc(pr.name)} print queue"><div class="st-pqh"><i class="st-pi" style="width:24px;height:24px">${PRN_IMG}</i><b>${esc(pr.name)}</b><span class="st-dim">${esc(on ? prnState(pc, pr) : 'Offline')}</span><button class="st-ib" data-pq="close" aria-label="Close" title="Close">✕</button></div>
        <div class="st-pqbar"><button class="st-btn" data-pq="pause"${j && on && !j.stuck && j.status !== 'Paused' && j.status !== 'Deleting' ? '' : ' disabled'}>Pause</button><button class="st-btn" data-pq="resume"${j && on && j.status === 'Paused' ? '' : ' disabled'}>Resume</button>
          <button class="st-btn" data-pq="restart"${j && on && j.status !== 'Deleting' ? '' : ' disabled'}>Restart</button><button class="st-btn" data-pq="cancel"${j && j.status !== 'Deleting' ? '' : ' disabled'}>Cancel</button><button class="st-btn" data-pq="cancelall"${pr.queue.some(x => x.status !== 'Deleting') ? '' : ' disabled'}>Cancel all</button></div>
        <div class="st-pqbody">${!on ? '<p class="st-pqempty">The Print Spooler service isn\'t running, so Windows can\'t show or print this queue.</p>' : pr.queue.length ? `<table class="st-pqt"><thead><tr><th>Document name</th><th>Status</th><th>Owner</th><th>Pages</th><th>Size</th><th>Submitted</th></tr></thead><tbody>${pr.queue.map(x => `<tr data-job="${esc(x.id)}" class="${x.id === S.pqSel ? 'on' : ''}"><td>${esc(x.doc)}</td><td class="${/Error|Deleting/.test(x.status) ? 'st-pqerr' : ''}">${esc(x.status || (x === pr.queue[0] ? 'Printing' : 'Waiting'))}</td><td>${esc(x.owner)}</td><td>${x.stuck ? `0 of ${x.pages}` : x.pages}</td><td>${esc(x.size)}</td><td>${t(x.t)}</td></tr>`).join('')}</tbody></table>` : '<p class="st-pqempty">There are no documents in the print queue.</p>'}</div>
        <div class="st-pqfoot">${on ? `${pr.queue.length} document${pr.queue.length === 1 ? '' : 's'} in queue${pc.printed && pc.printed.length ? ` &middot; ${pc.printed.filter(x => x.printer === pr.name).length} printed today` : ''}` : 'Print Spooler: stopped'}</div></div>`;
      root.appendChild(box);
      box.addEventListener('click', e => {
        const tr = e.target.closest('tr[data-job]'); if (tr) { S.pqSel = tr.dataset.job; SEC.pcRead(W(), ctx.machine, 'printq', 'gui'); pqRender(); return; }
        const b = e.target.closest('[data-pq]'); if (!b || b.disabled) return;
        const k = b.dataset.pq, w = W(), job = pr.queue.find(x => x.id === S.pqSel);
        if (k === 'close') { S.pq = null; S.pqSel = null; pqRender(); render(); return; }
        if (k === 'cancel' && job) SEC.jobCancel(w, ctx.machine, pr.id, job.id, 'gui');
        if (k === 'cancelall') for (const x of pr.queue.slice()) SEC.jobCancel(w, ctx.machine, pr.id, x.id, 'gui');
        if ((k === 'pause' || k === 'resume') && job) SEC.jobPause(w, ctx.machine, pr.id, job.id, k === 'pause', 'gui');
        if (k === 'restart' && job && job.stuck) { if (ctx.toast) ctx.toast('The job restarted... and got stuck again with the same error.'); }
        ctx.changed(); SEC.pcRead(w, ctx.machine, 'printq', 'gui'); pqRender();
      });
      box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); S.pq = null; pqRender(); } });
    }

    // ----- Apps > Installed apps -----
    function sortedApps(pc) {
      const q = lc(S.aq.trim());
      let list = pc.apps.filter(a => !q || lc(a.name).includes(q) || lc(a.publisher).includes(q));
      const by = { name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }), namez: (a, b) => b.name.localeCompare(a.name, undefined, { sensitivity: 'base' }),
        date: (a, b) => parseDate(b.installed) - parseDate(a.installed) || a.name.localeCompare(b.name), sizeL: (a, b) => parseSize(b.size) - parseSize(a.size) || a.name.localeCompare(b.name),
        sizeS: (a, b) => parseSize(a.size) - parseSize(b.size) || a.name.localeCompare(b.name) }[S.sort];
      return list.slice().sort(by);
    }
    function appRow(a) {
      const busy = S.busy.has(a.id);
      const meta = [a.version, a.publisher, a.installed].filter(Boolean).map(esc).join('&nbsp; | &nbsp;');
      return `<div class="st-app${busy ? ' busy' : ''}" data-app="${esc(a.id)}"><i class="st-aico">${appIcon(a)}</i>
        <div class="st-ainfo"><b>${esc(a.name)}</b>${busy ? '<small>Uninstalling...</small><span class="st-prog"><i></i></span>' : `<small>${meta}</small>`}</div>
        <span class="st-asz">${esc(a.size || '')}</span><button class="st-ib st-more" data-more="${esc(a.id)}" aria-label="More options" title="More options"${busy ? ' disabled' : ''}>${I.more}</button></div>`;
    }
    function pgInstalled(pc) {
      const list = sortedApps(pc);
      const sortL = (SORTS.find(s => s[0] === S.sort) || SORTS[0])[1];
      return h1('apps/installed') + `<label class="st-find st-asearch"><input type="text" placeholder="Search apps" aria-label="Search apps" value="${esc(S.aq)}" spellcheck="false" autocomplete="off"><i>${I.search}</i></label>
        <div class="st-tools"><span class="st-dd">Sort by: <button class="st-ddb" data-dd="sort">${esc(sortL)} <i>${I.chevD}</i></button></span><span class="st-dd">Filter by: <button class="st-ddb" data-dd="filter">${esc(S.filter)} <i>${I.chevD}</i></button></span>
          <span class="st-views">${[['list', 'List view'], ['grid', 'Grid view'], ['tiles', 'Tile view']].map(([v, l]) => `<button class="st-ib${S.view === v ? ' on' : ''}" data-view="${v}" aria-label="${l}" title="${l}" aria-pressed="${S.view === v}">${I[v]}</button>`).join('')}</span></div>
        <p class="st-count">${list.length} app${list.length === 1 ? '' : 's'} found</p>
        <div class="st-applist st-v-${S.view}">${list.map(appRow).join('')}</div>`;
    }
    // ----- Apps > Startup -----
    function pgStartup(pc) {
      const by = { name: (a, b) => a.name.localeCompare(b.name), status: (a, b) => (b.enabled - a.enabled) || a.name.localeCompare(b.name),
        impact: (a, b) => ['High', 'Medium', 'Low', 'None', 'Not measured'].indexOf(a.impact) - ['High', 'Medium', 'Low', 'None', 'Not measured'].indexOf(b.impact) || a.name.localeCompare(b.name) }[S.ssort];
      const list = pc.startup.slice().sort(by);
      const sl = { name: 'Name', status: 'Status', impact: 'Startup impact' }[S.ssort];
      return h1('apps/startup') + `<p class="st-p">Apps can be configured to start when you log in. In most cases, they will start minimized or may only start a background task.</p>
        <div class="st-tools"><span class="st-dd">Sort by: <button class="st-ddb" data-dd="ssort">${sl} <i>${I.chevD}</i></button></span></div>
        <div class="st-cards">${list.map(s => `<div class="st-card st-strow"><i class="st-aico sm">${appIcon(s)}</i><span class="st-ct"><b>${esc(s.name)}</b>${s.publisher ? `<small>${esc(s.publisher)}</small>` : ''}</span>
          <span class="st-imp">${esc(s.enabled ? (IMPACT[s.impact] || s.impact) : 'No impact')}</span>${toggle(s.enabled, `data-st="${esc(s.id)}" aria-label="${esc(s.name)}"`)}</div>`).join('')}</div>`;
    }

    // ---------------- events ----------------
    root.querySelector('.st-nav').addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (b) go(b.dataset.nav); });
    const goBack = () => { if (!S.hist.length) return; go(S.hist.pop(), { hist: false }); };
    root.querySelectorAll('.st-back').forEach(b => b.addEventListener('click', goBack));
    const hamClick = () => { S.navOpen = !S.navOpen; stEl.classList.toggle('st-navopen', S.navOpen); };
    root.querySelector('.st-ham').addEventListener('click', hamClick);
    root.querySelector('.st-ham2').addEventListener('click', hamClick);
    root.querySelector('.st-main').addEventListener('pointerdown', e => { if (S.navOpen && !e.target.closest('.st-ham2')) { S.navOpen = false; stEl.classList.remove('st-navopen'); } });
    pgEl.addEventListener('click', e => {
      const g = e.target.closest('[data-go]');
      if (g) {
        const t = g.dataset.go;
        if (t === '#winsec') { if (window.APPS_EXTRA.winsec) ctx.open('winsec'); return; }
        if (t.startsWith('#')) return; // a page this practice PC doesn't have
        go(t); return;
      }
      const pb = e.target.closest('[data-prn]'); if (pb) { S.prn = pb.dataset.prn; go('bt/printer'); return; }
      const m = e.target.closest('[data-more]'); if (m && !m.disabled) { moreMenu(m); return; }
      const dd = e.target.closest('[data-dd]'); if (dd) { ddMenu(dd); return; }
      const v = e.target.closest('[data-view]'); if (v) { S.view = v.dataset.view; render(); return; }
      const st = e.target.closest('[data-st]');
      if (st) { const pc = getPc(), s = pc && pc.startup.find(x => x.id === st.dataset.st); if (s) { SEC.setStartup(W(), ctx.machine, s.id, !s.enabled, 'gui'); ctx.changed(); render(); const n = pgEl.querySelector(`[data-st="${CSS.escape(s.id)}"]`); if (n) n.focus(); } return; }
      const cos = e.target.closest('[data-cos]'); if (cos) { const on = !cos.classList.contains('on'); cos.classList.toggle('on', on); cos.setAttribute('aria-checked', on); cos.previousElementSibling.textContent = on ? 'On' : 'Off'; return; }
      const un = e.target.closest('[data-wuun]'); if (un) { wuUninstallFly(un); return; }
      const tr = e.target.closest('[data-trun]'); if (tr) { runTroubleshooter(tr.dataset.trun); return; }
      const a = e.target.closest('[data-act]');
      if (a && a.dataset.act === 'pqopen' && S.prn) { S.pq = S.prn; S.pqSel = null; pqRender(); SEC.pcRead(W(), ctx.machine, 'printq', 'gui'); return; }
      if (a && a.dataset.act === 'wuresume') { const WS = WSL(); if (WS && WS.pcPause(W(), ctx.machine, 0, 'gui')) ctx.changed(); render(); return; }
      if (a && a.dataset.act === 'wurestart') { const WS = WSL(); if (WS) { const got = WS.pcRestart(W(), ctx.machine); ctx.changed(); S.upd.got = got.map(id => (WS.upd(W(), id) || {}).title).filter(Boolean); } render(); return; }
      if (a && a.dataset.act === 'checkupd' && !S.upd.busy && WSL()) { wuCheckNow(); return; }
      if (a && a.dataset.act === 'checkupd' && !S.upd.busy) {
        S.upd.busy = true; render();
        setTimeout(() => { S.upd.busy = false; S.upd.last = Date.now(); if (S.page === 'update') render(); }, 2600);
      }
    });
    pgEl.addEventListener('input', e => { if (e.target.closest('.st-asearch')) { S.aq = e.target.value; const pc = getPc(); if (!pc) return; const list = sortedApps(pc); pgEl.querySelector('.st-applist').innerHTML = list.map(appRow).join(''); pgEl.querySelector('.st-count').textContent = `${list.length} app${list.length === 1 ? '' : 's'} found`; } });
    stEl.addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (FLY) { e.preventDefault(); closeFly(true); } else if (S.navOpen) { S.navOpen = false; stEl.classList.remove('st-navopen'); } }
      else if ((e.key === 'Backspace' && e.altKey) || (e.key === 'ArrowLeft' && e.altKey)) { e.preventDefault(); goBack(); }
      else if (e.key === 'F5') { e.preventDefault(); render(); looked(); }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey) {
        // arrows move through the nav list, the app list and card lists
        const t = e.target, d = e.key === 'ArrowDown' ? 1 : -1;
        let set = null;
        if (t.closest('.st-nav')) set = [...root.querySelectorAll('.st-ni')];
        else if (t.closest('.st-app')) set = [...pgEl.querySelectorAll('.st-more:not([disabled])')];
        else if (t.closest('.st-cards')) set = [...t.closest('.st-cards').querySelectorAll('button')];
        if (!set || !set.length) return;
        e.preventDefault();
        const i = set.indexOf(t.closest('.st-ni') || t);
        const n = set[clamp(i < 0 ? 0 : i + d, 0, set.length - 1)]; if (n) n.focus();
      }
      else if (e.key === 'Delete' && e.target.closest('.st-app') && !e.target.closest('input')) { const r = e.target.closest('.st-app'); if (!S.busy.has(r.dataset.app)) { e.preventDefault(); uninstallFly(r.dataset.app); } }
    });

    // ----- "Find a setting" -----
    function index() {
      const out = NAV.map(([k, l]) => ({ l, go: k, k: l }));
      out.push({ l: 'Installed apps', go: 'apps/installed', k: 'installed apps uninstall programs add or remove programs programs and features appwiz.cpl remove apps' },
        { l: 'Startup apps', go: 'apps/startup', k: 'startup apps start automatically sign in' }, { l: 'Default apps', go: 'apps/defaults', k: 'default apps browser' },
        { l: 'Optional features', go: 'apps/optional', k: 'optional features' }, { l: 'Advanced app settings', go: 'apps/advanced', k: 'advanced app settings app execution aliases' },
        { l: 'About your PC', go: 'system/about', k: 'about pc name rename specs processor ram system info' }, { l: 'Check for updates', go: 'update', k: 'check for updates windows update' },
        { l: 'Windows Security', go: '#winsec', k: 'windows security defender antivirus virus' }, { l: 'Printers & scanners', go: 'bt/printers', k: 'printers scanners print queue printer spooler devices' },
        { l: 'Update history', go: 'update/history', k: 'update history installed updates kb hotfix quality updates' }, { l: 'Uninstall updates', go: 'update/uninstall', k: 'uninstall updates remove an update kb roll back' },
        { l: 'Pause updates', go: 'update', k: 'pause updates resume updates' }, { l: 'Active hours', go: 'update/advanced', k: 'active hours restart schedule' },
        { l: 'Advanced options', go: 'update/advanced', k: 'advanced windows update options delivery optimization optional updates' }, { l: 'Configured update policies', go: 'update/policies', k: 'configured update policies group policy wsus intranet managed by your organization' },
        { l: 'Troubleshoot', go: 'system/troubleshoot', k: 'troubleshoot troubleshooter fix problems' }, { l: 'Other troubleshooters', go: 'system/troubleshoot/other', k: 'other troubleshooters windows update troubleshooter fix problems printer audio internet' });
      for (const [p, rows] of Object.entries(ROWS)) for (const r of rows) if (!out.some(o => o.l === r[1])) out.push({ l: r[1], go: r[3] || p, k: r[1] + ' ' + r[2] });
      return out;
    }
    let sIdx = -1;
    function suggest() {
      const q = lc(findIn.value.trim());
      if (!q) { sugg.hidden = true; return []; }
      const m = index().filter(o => lc(o.l).includes(q) || lc(o.k).includes(q)).slice(0, 8);
      sIdx = -1;
      sugg.innerHTML = m.length ? m.map((o, i) => `<button class="st-sg" role="option" data-i="${i}" data-sgo="${esc(o.go)}"><i>${I.gear}</i>${esc(o.l)}</button>`).join('') : '<p class="st-sgn">No results found</p>';
      sugg.hidden = false;
      return m;
    }
    function pickSugg(goTo) {
      sugg.hidden = true; findIn.value = '';
      if (goTo === '#winsec') { if (window.APPS_EXTRA.winsec) ctx.open('winsec'); return; }
      go(goTo);
    }
    findIn.addEventListener('input', suggest);
    findIn.addEventListener('focus', () => { if (findIn.value.trim()) suggest(); });
    findIn.addEventListener('blur', () => setTimeout(() => { if (!root.contains(document.activeElement) || !sugg.contains(document.activeElement)) sugg.hidden = true; }, 150));
    findIn.addEventListener('keydown', e => {
      const bs = [...sugg.querySelectorAll('.st-sg')];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!bs.length) return; sIdx = clamp(sIdx + (e.key === 'ArrowDown' ? 1 : -1), 0, bs.length - 1); bs.forEach((b, i) => b.classList.toggle('hot', i === sIdx)); }
      else if (e.key === 'Enter') { e.preventDefault(); const b = bs[sIdx < 0 ? 0 : sIdx]; if (b) pickSugg(b.dataset.sgo); }
      else if (e.key === 'Escape') { e.stopPropagation(); findIn.value = ''; sugg.hidden = true; }
    });
    sugg.addEventListener('pointerdown', e => e.preventDefault());
    sugg.addEventListener('click', e => { const b = e.target.closest('[data-sgo]'); if (b) pickSugg(b.dataset.sgo); });

    // ---------------- flyouts and menus (in ctx.layer) ----------------
    let FLY = null;
    function closeFly(refocus) {
      if (!FLY) return;
      const f = FLY; FLY = null; f.el.remove();
      if (f.anchor) f.anchor.classList.remove('open');
      if (refocus && f.anchor && f.anchor.isConnected) f.anchor.focus();
    }
    function placeAt(el, anchor, alignRight) {
      ctx.layer.appendChild(el);
      const lr = ctx.layer.getBoundingClientRect(), r = anchor.getBoundingClientRect();
      let x = alignRight ? r.right - el.offsetWidth : r.left, y = r.bottom + 4;
      if (y + el.offsetHeight > lr.bottom - 4) y = r.top - el.offsetHeight - 4;
      el.style.left = clamp(x - lr.left, 4, Math.max(4, lr.width - el.offsetWidth - 4)) + 'px';
      el.style.top = clamp(y - lr.top, 4, Math.max(4, lr.height - el.offsetHeight - 4)) + 'px';
    }
    function menu(anchor, items, alignRight) {
      closeFly();
      const el = document.createElement('div'); el.className = 'st-menu'; el.setAttribute('role', 'menu');
      const ck = items.some(it => 'check' in it);
      el.innerHTML = items.map((it, i) => `<button class="st-mi" role="menuitem" data-i="${i}"${it.dis ? ' disabled' : ''}>${ck ? `<span class="st-mck">${it.check ? I.check : ''}</span>` : ''}<span>${esc(it.label)}</span></button>`).join('');
      placeAt(el, anchor, alignRight);
      FLY = { el, anchor }; anchor.classList.add('open');
      el.addEventListener('click', e => { const b = e.target.closest('.st-mi'); if (!b || b.disabled) return; const it = items[+b.dataset.i]; closeFly(); if (it.run) it.run(); });
      el.addEventListener('keydown', e => {
        const bs = [...el.querySelectorAll('.st-mi:not([disabled])')], i = bs.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]; if (n) n.focus(); }
        else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeFly(true); }
      });
      const f = el.querySelector('.st-mi:not([disabled])'); if (f) f.focus();
    }
    function moreMenu(btn) {
      const id = btn.dataset.more;
      menu(btn, [{ label: 'Modify', dis: true }, { label: 'Uninstall', run: () => uninstallFly(id) }], true);
    }
    function uninstallFly(id) {
      const btn = pgEl.querySelector(`[data-more="${CSS.escape(id)}"]`); if (!btn) return;
      closeFly();
      const el = document.createElement('div'); el.className = 'st-fly'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Uninstall');
      el.innerHTML = '<p>This app and its related info will be uninstalled.</p><div class="st-flyb"><button class="st-btn st-acc" data-yes="1">Uninstall</button></div>';
      placeAt(el, btn, true);
      FLY = { el, anchor: btn }; btn.classList.add('open');
      el.querySelector('[data-yes]').addEventListener('click', () => { closeFly(); doUninstall(id); });
      el.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeFly(true); } });
      el.querySelector('[data-yes]').focus();
    }
    function doUninstall(id) {
      const pc = getPc(); if (!pc || !pc.apps.some(a => a.id === id) || S.busy.has(id)) return;
      S.busy.set(id, setTimeout(() => {
        S.busy.delete(id);
        const p2 = getPc();
        if (p2 && p2.apps.some(a => a.id === id)) { SEC.uninstall(W(), ctx.machine, id, 'gui'); ctx.changed(); }
        if (S.page === 'apps/installed') render();
      }, 1700));
      if (S.page === 'apps/installed') render();
    }
    function ddMenu(b) {
      const k = b.dataset.dd;
      if (k === 'sort') return menu(b, SORTS.map(([v, l]) => ({ label: l, check: S.sort === v, run: () => { S.sort = v; render(); } })));
      if (k === 'filter') return menu(b, ['All drives', 'Local Disk (C:)'].map(l => ({ label: l, check: S.filter === l, run: () => { S.filter = l; render(); } })));
      if (k === 'ssort') return menu(b, [['name', 'Name'], ['status', 'Status'], ['impact', 'Startup impact']].map(([v, l]) => ({ label: l, check: S.ssort === v, run: () => { S.ssort = v; render(); } })));
      const WS = WSL(); if (!WS) return;
      // Windows 11 pauses updates 1 to 5 weeks at a time.
      if (k === 'wupause') return menu(b, [1, 2, 3, 4, 5].map(n => ({ label: `Pause for ${n} week${n > 1 ? 's' : ''}`, run: () => { if (WS.pcPause(W(), ctx.machine, n, 'gui')) ctx.changed(); render(); } })), true);
      if (k === 'wuactive') { const c = WS.client(W(), ctx.machine); return menu(b, WS.ACTIVE.map(r => ({ label: r, check: c.active === r, run: () => { if (WS.pcActive(W(), ctx.machine, r, 'gui')) ctx.changed(); render(); } })), true); }
    }
    const outside = e => { if (FLY && !FLY.el.contains(e.target) && !(FLY.anchor && FLY.anchor.contains(e.target))) closeFly(); };
    document.addEventListener('pointerdown', outside, true);

    render(true);
    return {
      render() { render(); },
      closeDialogs() { closeFly(); sugg.hidden = true; if (S.pq) { S.pq = null; pqRender(); } },
      onOpen(arg) {
        const a = lc(arg);
        const map = { apps: 'apps/installed', 'installed apps': 'apps/installed', appsfeatures: 'apps/installed', 'appwiz.cpl': 'apps/installed', startup: 'apps/startup', startupapps: 'apps/startup', home: 'home', about: 'system/about', appsmain: 'apps', printers: 'bt/printers', 'printers & scanners': 'bt/printers',
          'windows update': 'update', windowsupdate: 'update', updatehistory: 'update/history', 'update history': 'update/history', uninstallupdates: 'update/uninstall', 'uninstall updates': 'update/uninstall',
          activehours: 'update/advanced', 'active hours': 'update/advanced', 'advanced options': 'update/advanced', policies: 'update/policies', troubleshoot: 'system/troubleshoot', troubleshooters: 'system/troubleshoot/other', 'other troubleshooters': 'system/troubleshoot/other' };
        const p = map[a] || (NAVNAME[a] ? a : null);
        if (p) { go(p); S.first = false; return; }
        if (S.first) { S.first = false; go('home', { hist: false }); return; }
        render(); looked();
      },
    };
  }

  window.APPS_EXTRA.settings = {
    title: 'Settings',
    icon: APP_ICON,
    size: [0.7, 0.8],
    kind: 'System',
    keywords: ['settings', 'apps', 'installed apps', 'uninstall', 'add or remove programs', 'appwiz.cpl', 'programs and features', 'ms-settings', 'startup apps', 'windows update', 'printers', 'print queue', 'printers & scanners', 'update history', 'uninstall updates', 'pause updates', 'active hours', 'troubleshoot'],
    desktop: false,
    hidden: false,
    mount,
  };
})();
