// explorer.js: File Explorer on DC01, made to look and work like File Explorer in Windows 11 / Windows Server 2025:
// tab strip, address bar with breadcrumbs, search box, command bar, navigation pane, Details and icon views,
// status bar, the Windows 11 context menus, Properties (with the Previous Versions tab) and a read-only Notepad.
// Data: the file shares in w.files (D:\Shares\Recipes, Office, Photos). Changes only go through SEC.fileDelete / SEC.restoreSnap.
// onOpen(arg): a folder path ('D:\\Shares\\Recipes', 'D:', 'C:\\Users'), a share path ('\\\\DC01\\Recipes'),
//              or 'home' | 'thispc' | 'network' | 'gallery'. No arg = keep the current folder.
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = s => encodeURIComponent(s), dec = s => decodeURIComponent(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lc = s => String(s ?? '').toLowerCase();
  const num = n => Number(n).toLocaleString('en-US');
  const pad = n => String(n).padStart(2, '0');
  const svg = (inner, vb) => `<svg viewBox="0 0 ${vb || 16} ${vb || 16}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const HOUR = 3600000, DAY = 86400000;
  const BOOT = Date.now();
  const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

  // ---------- formatting (the way Explorer shows it) ----------
  function fmtDate(t) { const d = new Date(t); let h = d.getHours(); const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h}:${pad(d.getMinutes())} ${ap}`; }
  function fmtLong(t, secs) {
    const d = new Date(t); let h = d.getHours(); const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12;
    return `${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}, ${h}:${pad(d.getMinutes())}${secs === false ? '' : ':' + pad(d.getSeconds())} ${ap}`;
  }
  const sig3 = v => v < 10 ? (Math.floor(v * 100) / 100).toFixed(2) : v < 100 ? (Math.floor(v * 10) / 10).toFixed(1) : String(Math.floor(v));
  function fmtBytes(b) { if (b < 1024) return num(b) + ' bytes'; let v = b / 1024, u = 'KB'; if (v >= 1000) { v /= 1024; u = 'MB'; } if (v >= 1000) { v /= 1024; u = 'GB'; } return sig3(v) + ' ' + u; }
  const bytesOf = kb => Math.max(0, Math.round(kb * 1024));
  const onDisk = b => Math.ceil(b / 4096) * 4096;
  const gmt = t => { const d = new Date(t); return `@GMT-${d.getUTCFullYear()}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())}-${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}.${pad(d.getUTCSeconds())}`; };

  // ---------- icons ----------
  const PAGE = '<path d="M3.5 1.5h6l3 3v10h-9z" fill="#fff" stroke="#8a8a8a" stroke-width=".8" stroke-linejoin="round"/><path d="M9.5 1.5v3h3" fill="#ececec" stroke="#8a8a8a" stroke-width=".8" stroke-linejoin="round"/>';
  const badge = (c, t, w) => `<rect x=".6" y="6.4" width="${w || 8}" height="7.6" rx="1.2" fill="${c}"/><text x="${.6 + (w || 8) / 2}" y="12.3" font-family="Segoe UI,Arial,sans-serif" font-size="${w ? 3.9 : 6}" font-weight="700" fill="#fff" text-anchor="middle">${t}</text>`;
  const FOLDER = '<path d="M1.2 3.6c0-.6.4-1 1-1h3.7l1.6 1.6h6.3c.6 0 1 .4 1 1v7.6c0 .6-.4 1-1 1H2.2c-.6 0-1-.4-1-1z" fill="#dc9c22"/><path d="M1.2 5.9h13.6v6.9c0 .6-.4 1-1 1H2.2c-.6 0-1-.4-1-1z" fill="#ffc83d"/><path d="M1.2 5.9h13.6v.7H1.2z" fill="#ffda70"/>';
  const DRIVE = '<rect x=".8" y="6" width="14.4" height="7" rx="1.3" fill="#dfe3e8" stroke="#7d8793" stroke-width=".7"/><rect x="2.2" y="10.4" width="7.5" height=".9" fill="#a3abb5"/><circle cx="12.7" cy="10.9" r=".75" fill="#2dbb55"/>';
  const FI = {
    folder: svg(FOLDER),
    word: svg(PAGE + '<path d="M9.6 7.5h1.8M9.6 9.5h1.8M9.6 11.5h1.8" stroke="#9db8e0" stroke-width=".8"/>' + badge('#185abd', 'W')),
    excel: svg(PAGE + '<path d="M9.6 7.5h1.8M9.6 9.5h1.8M9.6 11.5h1.8" stroke="#8cc5a3" stroke-width=".8"/>' + badge('#107c41', 'X')),
    ppt: svg(PAGE + '<circle cx="10.6" cy="9.4" r="1.4" fill="#f0a48a"/>' + badge('#c43e1c', 'P')),
    pdf: svg(PAGE + '<path d="M5 6.5h5.5" stroke="#e8a0a0" stroke-width=".8"/>' + badge('#c4262e', 'PDF', 10)),
    txt: svg(PAGE + '<path d="M5.2 6.6h5.6M5.2 8.4h5.6M5.2 10.2h5.6M5.2 12h3.6" stroke="#7a8794" stroke-width=".75"/>'),
    img: svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1" fill="#fff" stroke="#8a8a8a" stroke-width=".8"/><rect x="2.5" y="3.5" width="11" height="9" fill="#cde7fb"/><circle cx="10.6" cy="5.9" r="1.3" fill="#ffc83d"/><path d="M2.5 12.5l3.6-4.3 2.6 2.8 1.7-1.7 3.1 3.2z" fill="#3a9b4b"/>'),
    blank: svg(PAGE),
    driveC: svg(DRIVE + '<g transform="translate(4.4 .9)"><rect width="3.2" height="3.2" fill="#0078d4"/><rect x="3.6" width="3.2" height="3.2" fill="#0078d4"/><rect y="3.6" width="3.2" height="1.6" fill="#0078d4"/><rect x="3.6" y="3.6" width="3.2" height="1.6" fill="#0078d4"/></g>'),
    driveD: svg(DRIVE),
    thispc: svg('<rect x="1" y="2" width="14" height="9.5" rx="1" fill="#1f6fbf"/><rect x="2" y="3" width="12" height="7.5" fill="#5fb2f2"/><path d="M6 11.5h4l.6 2.2H5.4z" fill="#7d8793"/><rect x="4" y="13.5" width="8" height="1.1" rx=".5" fill="#7d8793"/>'),
    home: svg('<path d="M8 1.6l6.6 5.7v6.9c0 .5-.4.8-.8.8H10V10.3H6V15H2.2c-.4 0-.8-.3-.8-.8V7.3z" fill="#e9f2fc" stroke="#2b6cb8" stroke-width=".9" stroke-linejoin="round"/><rect x="6" y="10.3" width="4" height="4.7" fill="#ffc83d"/>'),
    gallery: svg('<rect x="3.5" y="1.5" width="11" height="9" rx="1" fill="#8ec5f7" stroke="#2b6cb8" stroke-width=".7"/><rect x="1.5" y="4.5" width="11" height="9" rx="1" fill="#fff" stroke="#2b6cb8" stroke-width=".7"/><path d="M2.5 12.5l3-3.3 2.2 2.2 1.5-1.4 2.3 2.5z" fill="#3a9b4b"/><circle cx="9.5" cy="7" r="1" fill="#ffc83d"/>'),
    network: svg('<rect x="2" y="1.5" width="12" height="8" rx=".8" fill="#1f6fbf"/><rect x="3" y="2.5" width="10" height="6" fill="#5fb2f2"/><path d="M8 9.5v3M1.5 13h13" stroke="#5f6b78" stroke-width="1.1"/><rect x="6.4" y="11.8" width="3.2" height="2.4" rx=".4" fill="#5f6b78"/>'),
    desktop: svg('<rect x="1" y="2.5" width="14" height="9.5" rx="1" fill="#0f6cbd"/><rect x="2" y="3.5" width="12" height="7.5" fill="#4cc2ff"/><path d="M6 12h4l.4 1.8H5.6z" fill="#7d8793"/>'),
    downloads: svg('<circle cx="8" cy="8" r="7" fill="#1f9d55"/><path d="M8 3.8v7M4.8 7.8L8 11l3.2-3.2" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    documents: svg('<path d="M3.5 1.5h6l3 3v10h-9z" fill="#e9f2fc" stroke="#2b6cb8" stroke-width=".8" stroke-linejoin="round"/><path d="M5.3 7h5.4M5.3 9h5.4M5.3 11h3.6" stroke="#2b6cb8" stroke-width=".8"/>'),
    pictures: svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1.4" fill="#2b88d8"/><circle cx="10.8" cy="6" r="1.4" fill="#ffd45e"/><path d="M1.5 12l4-4.5 3 3 1.7-1.6 4.3 4.2v.3H1.5z" fill="#bfe2ff"/>'),
    music: svg('<circle cx="8" cy="8" r="7" fill="#f7630c"/><path d="M6.6 11.2V4.8l4.4-1.1v6" stroke="#fff" stroke-width="1.1" fill="none"/><circle cx="5.6" cy="11.3" r="1.3" fill="#fff"/><circle cx="10" cy="9.9" r="1.3" fill="#fff"/>'),
    videos: svg('<rect x="1" y="3" width="14" height="10" rx="1.6" fill="#8661c5"/><path d="M6.6 5.6v4.8L10.7 8z" fill="#fff"/>'),
  };
  const sc = (inner) => svg(`<g fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`);
  const CI = {
    new: svg('<circle cx="8" cy="8" r="6.6" fill="none" stroke="#005fb8"/><path d="M8 4.9v6.2M4.9 8h6.2" stroke="#005fb8" stroke-width="1.1" stroke-linecap="round"/>'),
    cut: sc('<circle cx="4.4" cy="12" r="2"/><circle cx="11.6" cy="12" r="2"/><path d="M5.6 10.4L11.4 2M10.4 10.4L4.6 2"/>'),
    copy: sc('<rect x="5" y="4.5" width="8.5" height="10" rx="1.4"/><path d="M3 11.5V3.2c0-.8.6-1.4 1.4-1.4h6"/>'),
    paste: sc('<path d="M5 2.5H3.8c-.7 0-1.3.6-1.3 1.3v9.4c0 .7.6 1.3 1.3 1.3h8.4c.7 0 1.3-.6 1.3-1.3V3.8c0-.7-.6-1.3-1.3-1.3H11"/><rect x="5" y="1.5" width="6" height="2.6" rx=".8"/>'),
    rename: sc('<path d="M8.5 4.5H2.8c-.7 0-1.3.6-1.3 1.3v4.4c0 .7.6 1.3 1.3 1.3h5.7M12.5 4.5h.7c.7 0 1.3.6 1.3 1.3v4.4c0 .7-.6 1.3-1.3 1.3h-.7M10.5 2v12M9 2h3M9 14h3"/>'),
    share: sc('<path d="M10 2.2l4 3.8-4 3.7V7.6c-3 0-4.8 1-6.4 3.3.4-3.6 2.4-6 6.4-6.4z"/><path d="M12.5 11v1.7c0 .5-.4.8-.8.8H3.3c-.5 0-.8-.3-.8-.8V5.2"/>'),
    del: sc('<path d="M2.5 4h11M6.2 4V2.6h3.6V4M3.9 4l.8 9.4c.1.6.5 1 1 1h4.6c.6 0 1-.4 1-1L12.1 4M6.7 6.6v5.3M9.3 6.6v5.3"/>'),
    sort: sc('<path d="M4.5 2.5v11M2.2 11.2l2.3 2.3 2.3-2.3M11.5 13.5v-11M9.2 4.8l2.3-2.3 2.3 2.3"/>'),
    view: sc('<rect x="1.5" y="2.5" width="13" height="11" rx="1.4"/><path d="M1.5 6.2h13M1.5 9.8h13M5.5 2.5v11"/>'),
    more: svg('<circle cx="3.2" cy="8" r="1.1" fill="currentColor"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/><circle cx="12.8" cy="8" r="1.1" fill="currentColor"/>'),
    details: sc('<rect x="1.5" y="2.5" width="13" height="11" rx="1.4"/><path d="M9.5 2.5v11M11.2 5.2h1.6M11.2 7.4h1.6M11.2 9.6h1.6"/>'),
    props: sc('<rect x="2.5" y="1.5" width="11" height="13" rx="1.4"/><path d="M5 5h6M5 8h6M5 11h3.5"/>'),
    open: sc('<path d="M1.5 4.2c0-.6.5-1.2 1.2-1.2h3.1l1.5 1.5h5.5c.6 0 1.2.5 1.2 1.2v6.6c0 .6-.5 1.2-1.2 1.2H2.7c-.6 0-1.2-.5-1.2-1.2z"/>'),
    path: sc('<rect x="1.5" y="3.5" width="13" height="9" rx="1.4"/><path d="M4.2 10l1.8-4M7.2 10L9 6M10.6 9.2h1.8"/>'),
    pin: sc('<path d="M9.7 1.9l4.4 4.4-1.4.5-2.4 2.4.2 2.7-1 1-2.6-2.6L3.2 14l-.2-.2L6.7 10 4.1 7.4l1-1 2.7.2 2.4-2.4z"/>'),
    unpin: sc('<path d="M9.7 1.9l4.4 4.4-1.4.5-2.4 2.4.2 2.7-1 1-2.6-2.6L3.2 14l-.2-.2L6.7 10 4.1 7.4l1-1 2.7.2 2.4-2.4zM2 2l12 12"/>'),
    restore: sc('<path d="M2.8 8.6A5.3 5.3 0 1 0 4.6 4"/><path d="M2.5 1.8v2.9h2.9M8 5.2V8l2 1.5"/>'),
    zip: sc('<path d="M1.5 4.2c0-.6.5-1.2 1.2-1.2h3.1l1.5 1.5h5.5c.6 0 1.2.5 1.2 1.2v6.6c0 .6-.5 1.2-1.2 1.2H2.7c-.6 0-1.2-.5-1.2-1.2z"/><path d="M8 6.5v1M8 8.5v1M8 10.5v1"/>'),
    showmore: sc('<rect x="1.5" y="1.5" width="13" height="13" rx="2"/><path d="M5.2 8h5.6M8 5.2v5.6"/>'),
    openwith: sc('<rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1"/><path d="M11.75 9.5v4.5M9.5 11.75H14"/>'),
    refresh: sc('<path d="M13.2 8.4a5.2 5.2 0 1 1-1.6-4"/><path d="M12.4 1.6v3h-3"/>'),
    back: sc('<path d="M13.5 8h-11M6.6 3.8L2.4 8l4.2 4.2"/>'),
    fwd: sc('<path d="M2.5 8h11M9.4 3.8L13.6 8l-4.2 4.2"/>'),
    up: sc('<path d="M8 13.5v-11M3.8 6.6L8 2.4l4.2 4.2"/>'),
    search: sc('<circle cx="6.6" cy="6.6" r="4.6"/><path d="M10 10l4.2 4.2"/>'),
    undo: sc('<path d="M5.2 3.6L2.3 6.5l2.9 2.9"/><path d="M2.6 6.5h7.2a3.6 3.6 0 0 1 0 7.2H7"/>'),
    selall: sc('<rect x="1.5" y="1.5" width="13" height="13" rx="2" stroke-dasharray="2 1.6"/><path d="M4.8 8.2l2.2 2.2 4.4-4.6"/>'),
    selnone: sc('<rect x="1.5" y="1.5" width="13" height="13" rx="2" stroke-dasharray="2 1.6"/>'),
    selinv: sc('<rect x="1.5" y="1.5" width="13" height="13" rx="2" stroke-dasharray="2 1.6"/><path d="M5 11L11 5"/>'),
    options: sc('<circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/>'),
    large: sc('<rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1"/><rect x="9" y="9" width="5.5" height="5.5" rx="1"/>'),
    list: sc('<path d="M5 3.5h9.5M5 8h9.5M5 12.5h9.5"/><circle cx="2.2" cy="3.5" r=".5"/><circle cx="2.2" cy="8" r=".5"/><circle cx="2.2" cy="12.5" r=".5"/>'),
    terminal: sc('<rect x="1.5" y="2.5" width="13" height="11" rx="1.6"/><path d="M4.2 6.2l2.2 1.9-2.2 1.9M8 10.5h3.6"/>'),
  };
  const CHEV_R = sc('<path d="M6 3.8l4.2 4.2L6 12.2"/>');
  const CHEV_D = sc('<path d="M3.8 6l4.2 4.2L12.2 6"/>');
  const CHEV_U = sc('<path d="M3.8 10l4.2-4.2 4.2 4.2"/>');
  const CHECK = sc('<path d="M3 8.4l3.2 3.2L13 4.8"/>');
  const DOT = svg('<circle cx="8" cy="8" r="2.6" fill="currentColor"/>');
  const XSVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M.8.8l8.4 8.4M9.2.8L.8 9.2" stroke="currentColor" stroke-width="1"/></svg>';
  const MBI = {
    err: svg('<circle cx="16" cy="16" r="14" fill="#d13438"/><path d="M11 11l10 10M21 11L11 21" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>', 32),
    warn: svg('<path d="M16 3.5L29.5 27.5h-27z" fill="#ffc83d" stroke="#b38600" stroke-linejoin="round"/><path d="M16 11.5v8.5" stroke="#1b1b1b" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="23.6" r="1.6" fill="#1b1b1b"/>', 32),
    info: svg('<circle cx="16" cy="16" r="14" fill="#0067c0"/><circle cx="16" cy="9.6" r="1.9" fill="#fff"/><path d="M16 14v10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>', 32),
  };
  const NPICON = svg('<rect x="2.5" y="1.5" width="11" height="13" rx="1.4" fill="#fff" stroke="#2b6cb8" stroke-width=".9"/><rect x="2.5" y="1.5" width="11" height="3" rx="1.2" fill="#2b88d8"/><path d="M4.8 7h6.4M4.8 9.2h6.4M4.8 11.4h4" stroke="#2b6cb8" stroke-width=".8"/>');
  const APPICON = '<svg viewBox="0 0 32 32"><path d="M2.5 7.2c0-1.2 1-2.2 2.2-2.2h7.5l3 3h12.1c1.2 0 2.2 1 2.2 2.2v14.6c0 1.2-1 2.2-2.2 2.2H4.7c-1.2 0-2.2-1-2.2-2.2z" fill="#dc9c22"/><path d="M2.5 11.5h27v13.3c0 1.2-1 2.2-2.2 2.2H4.7c-1.2 0-2.2-1-2.2-2.2z" fill="#ffc83d"/><path d="M2.5 11.5h27v1.2h-27z" fill="#ffda70"/><path d="M8 18.5h16v8.5H8z" fill="#0f6cbd"/><path d="M8 18.5h16v1.6H8z" fill="#2f8be0"/></svg>';

  // ---------- the file system ----------
  const DRIVES = { 'C:\\': { label: 'Local Disk', total: 126, free: 38.2 }, 'D:\\': { label: 'Data', total: 499, free: 412 } };
  const driveName = r => `${DRIVES[r].label} (${r.slice(0, 2)})`;
  const USERDIR = 'C:\\Users\\Administrator';
  const LIB = ['Desktop', 'Downloads', 'Documents', 'Pictures', 'Music', 'Videos'];
  const LIBI = {}; LIB.forEach(n => { LIBI[lc(USERDIR + '\\' + n)] = FI[lc(n)]; });
  const CDIRS = { // static C: drive [name, days ago]
    'C:\\': [['PerfLogs', 612], ['Program Files', 38], ['Program Files (x86)', 214], ['Users', 389], ['Windows', 5]],
    'C:\\Users': [['Administrator', 389], ['Public', 612]],
    [USERDIR]: LIB.map(n => [n, 389]),
    'C:\\Users\\Public': [['Public Desktop', 612], ['Public Documents', 612], ['Public Downloads', 612], ['Public Music', 612], ['Public Pictures', 612], ['Public Videos', 612]],
  };
  const isRoot = p => /^[A-Z]:\\$/.test(p);
  const isPath = l => /^[A-Z]:\\/.test(l || '');
  const isSnap = l => /^snap:/.test(l || '');
  const snapOf = l => { const m = /^snap:(\d+):(.*)$/.exec(l || ''); return m ? { t: +m[1], path: m[2] } : null; };
  const join = (p, n) => p.endsWith('\\') ? p + n : p + '\\' + n;
  const parentPath = p => { if (isRoot(p)) return null; const i = p.lastIndexOf('\\'); return i <= 2 ? p.slice(0, 3) : p.slice(0, i); };
  const base = p => isRoot(p) ? driveName(p) : p.slice(p.lastIndexOf('\\') + 1);
  const shareOf = (w, p) => w && w.files && w.files[p] ? p.slice(p.lastIndexOf('\\') + 1) : null;

  function newest(w, p) {
    let t = 0; const pre = lc(p);
    for (const [k, F] of Object.entries((w && w.files) || {})) if (lc(k) === pre || lc(k).startsWith(pre.endsWith('\\') ? pre : pre + '\\')) for (const f of F.files) t = Math.max(t, f.t);
    return t || BOOT - 40 * DAY - 5 * HOUR;
  }
  function subdirs(w, path) {
    const out = new Map();
    for (const [n, days] of (CDIRS[path] || [])) out.set(lc(n), { name: n, path: join(path, n), t: BOOT - days * DAY - (hash(n) % 600) * 60000 });
    const pre = lc(path.endsWith('\\') ? path : path + '\\');
    for (const k of Object.keys((w && w.files) || {})) {
      if (!lc(k).startsWith(pre)) continue;
      const seg = k.slice(pre.length).split('\\')[0];
      if (!seg || out.has(lc(seg))) continue;
      const p = join(path, seg); out.set(lc(seg), { name: seg, path: p, t: newest(w, p) });
    }
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }));
  }
  function canon(w, p) { // case-insensitive walk to the real path, or null
    const m = /^([A-Za-z]):\\?(.*)$/.exec(String(p || '')); if (!m) return null;
    let cur = m[1].toUpperCase() + ':\\'; if (!DRIVES[cur]) return null;
    for (const seg of m[2].split('\\').filter(Boolean)) {
      if (seg === '.') continue;
      if (seg === '..') { cur = parentPath(cur) || cur; continue; }
      const d = subdirs(w, cur).find(x => lc(x.name) === lc(seg)); if (!d) return null;
      cur = d.path;
    }
    return cur;
  }
  function walkAll(w, path, fn) { // every folder and file under path
    for (const d of subdirs(w, path)) { fn({ kind: 'dir', d, folder: path }); walkAll(w, d.path, fn); }
    const F = w.files && w.files[path];
    if (F) for (const f of F.files) fn({ kind: 'file', f, folder: path });
  }
  function folderStats(w, path) { let files = 0, dirs = 0, bytes = 0, disk = 0; walkAll(w, path, x => { if (x.kind === 'dir') dirs++; else { files++; bytes += bytesOf(x.f.size); disk += onDisk(bytesOf(x.f.size)); } }); return { files, dirs, bytes, disk }; }

  // ---------- file types ----------
  const EXT = { docx: ['Microsoft Word Document', 'word'], doc: ['Microsoft Word 97 - 2003 Document', 'word'], xlsx: ['Microsoft Excel Worksheet', 'excel'], xls: ['Microsoft Excel 97-2003 Worksheet', 'excel'],
    pptx: ['Microsoft PowerPoint Presentation', 'ppt'], pdf: ['PDF Document', 'pdf'], txt: ['Text Document', 'txt'], jpg: ['JPG File', 'img'], jpeg: ['JPEG File', 'img'], png: ['PNG File', 'img'], gif: ['GIF File', 'img'], bmp: ['BMP File', 'img'] };
  function ftype(name) { const m = /\.([^.\\]+)$/.exec(name); if (!m) return ['File', 'blank', '']; const e = lc(m[1]); return EXT[e] ? EXT[e].concat(e) : [m[1].toUpperCase() + ' File', 'blank', e]; }
  const typeName = x => x.kind === 'dir' ? 'File folder' : x.kind === 'drive' ? 'Local Disk' : ftype(x.name)[0];

  // ---------- what's in the .txt files ----------
  const RANSOM = [
    '~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~',
    '    OOPS! YOUR RECIPES HAVE BEEN CRUMBLED',
    '~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~*~',
    '',
    'Hello, Mochi Cafe.',
    '',
    'All your recipes, menus and allergy charts have been',
    'smashed into tiny crumbs. They now end in .crumbled and',
    'no app on earth can open them. Go ahead. Try.',
    '',
    'Want your Secret Mochi Recipe back? Send 2 bitcoin to:',
    '',
    '    1CRUMBLExPRETENDxWALLETxNOTxREALx000',
    '',
    'You have 48 hours. After that the crumbs go stale',
    'and you will NEVER BAKE AGAIN.',
    '',
    'Do NOT rename the files. Do NOT call your IT people.',
    'They cannot help you. (They definitely cannot.)',
    '',
    'Hugs and crumbs,',
    '   ~ the Crumble gang ~',
  ].join('\r\n');
  const SHOPPING = ['Shopping list', '', '- glutinous rice flour (2 bags)', '- red bean paste', '- strawberries (for daifuku)', '- matcha powder', '- potato starch', '- honey', '- milk', '- butter (LOTS, Bun\'s croissants)', '- cinnamon'].join('\r\n');
  const noteText = x => x.note ? RANSOM : lc(x.name) === 'shopping list.txt' ? SHOPPING : '';

  function copyText(s) {
    const fallback = () => { const a = document.activeElement, ta = document.createElement('textarea'); ta.value = s; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (err) { /* ignore */ } ta.remove(); if (a && a.focus) a.focus({ preventScroll: true }); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).catch(fallback); else fallback(); } catch (err) { fallback(); }
  }

  const COLN = { name: 'Name', date: 'Date modified', type: 'Type', size: 'Size', folder: 'Folder', loc: 'File location' };
  const VIEWS = [['xl', 'Extra large icons'], ['l', 'Large icons'], ['m', 'Medium icons'], ['s', 'Small icons'], ['list', 'List'], ['details', 'Details'], ['tiles', 'Tiles'], ['content', 'Content']];
  const SEP = { sep: true };

  function mount(root, host) {
    const W = () => host.world();
    const S = {
      loc: 'home', back: [], fwd: [], q: '', qRead: false,
      sel: new Set(), focus: null, anchor: null,
      view: 'details', compact: false, ext: true, navPane: true,
      sort: { col: 'name', dir: 1 },
      colw: { name: 260, date: 150, type: 180, size: 84, folder: 200, loc: 240 },
      exp: new Set(['thispc']), qa: LIB.map(n => USERDIR + '\\' + n), recent: [], navW: 196,
      sec: { qa: true, fav: true, rec: true, drv: true }, edit: false,
    };
    let items = [], mode = 'list';

    root.innerHTML = `<div class="fx" tabindex="-1">
      <div class="fx-tabs" role="tablist"><div class="fx-tab" role="tab" aria-selected="true"><i class="fx-tabi"></i><span class="fx-tabt"></span><button class="fx-tabx" data-cmd="closetab" aria-label="Close tab" title="Close tab (Ctrl+W)">${XSVG}</button></div><button class="fx-tabadd" aria-label="Add new tab" title="Add new tab (Ctrl+T)" disabled>${sc('<path d="M8 3v10M3 8h10"/>')}</button></div>
      <div class="fx-addr">
        <button class="fx-nb" data-cmd="back" aria-label="Back" title="Back (Alt+Left Arrow)">${CI.back}</button>
        <button class="fx-nb" data-cmd="fwd" aria-label="Forward" title="Forward (Alt+Right Arrow)">${CI.fwd}</button>
        <button class="fx-nb" data-cmd="up" aria-label="Up" title="Up to parent folder (Alt+Up Arrow)">${CI.up}</button>
        <button class="fx-nb" data-cmd="refresh" aria-label="Refresh" title="Refresh (F5)">${CI.refresh}</button>
        <div class="fx-bc" role="toolbar" aria-label="Address"></div>
        <div class="fx-sb"><input class="fx-sq" type="text" spellcheck="false" autocomplete="off" aria-label="Search"><button class="fx-sqx" data-cmd="clearq" aria-label="Clear search" hidden>${XSVG}</button><i class="fx-sqi">${CI.search}</i></div>
      </div>
      <div class="fx-cmd" role="toolbar" aria-label="Command bar"></div>
      <div class="fx-main">
        <div class="fx-nav" tabindex="0" role="tree" aria-label="Navigation pane"></div>
        <div class="fx-split" title=""></div>
        <div class="fx-body"><div class="fx-bar" hidden></div><div class="fx-view" tabindex="0" role="listbox" aria-multiselectable="true" aria-label="Items View"></div></div>
      </div>
      <div class="fx-status"><span class="fx-st1"></span><span class="fx-st2"></span><span class="fx-stsp"></span>
        <button class="fx-vb" data-cmd="view:details" aria-label="Details" title="Displays information about each item in the window.">${CI.list}</button><button class="fx-vb" data-cmd="view:l" aria-label="Large icons" title="Displays items by using large thumbnails.">${CI.large}</button></div>
    </div>`;
    const fx = root.querySelector('.fx'), $ = s => fx.querySelector(s);
    const tabT = $('.fx-tabt'), tabI = $('.fx-tabi'), bcEl = $('.fx-bc'), sq = $('.fx-sq'), sqx = $('.fx-sqx'), cmdEl = $('.fx-cmd');
    const navEl = $('.fx-nav'), splitEl = $('.fx-split'), barEl = $('.fx-bar'), viewEl = $('.fx-view'), st1 = $('.fx-st1'), st2 = $('.fx-st2');
    const menus = document.createElement('div'); menus.className = 'xmenus fx-menus';
    (host.layer || document.body).appendChild(menus);

    // ---------- reads (the "looked again" star) ----------
    function readLoc(loc) { const w = W(); if (isPath(loc) && w.files && w.files[loc]) SEC.read(w, 'file:' + loc, 'gui'); }
    function scopeRoots() { if (isPath(S.loc)) return [S.loc]; if (S.loc === 'thispc' || S.loc === 'home') return Object.keys(DRIVES); return []; }
    function readSearch() {
      const w = W(); if (!w.files) return;
      const roots = scopeRoots().map(lc);
      for (const k of Object.keys(w.files)) if (roots.some(r => lc(k) === r || lc(k).startsWith(r.endsWith('\\') ? r : r + '\\'))) SEC.read(w, 'file:' + k, 'gui');
    }
    function changed() { if (host.changed) host.changed(); renderAll(); }

    // ---------- locations ----------
    function locName(loc) {
      if (loc === 'home') return 'Home'; if (loc === 'gallery') return 'Gallery'; if (loc === 'thispc') return 'This PC'; if (loc === 'network') return 'Network';
      const s = snapOf(loc); if (s) return `${base(s.path)} (${fmtLong(s.t, false)})`;
      return isPath(loc) ? base(loc) : String(loc);
    }
    function locIcon(loc) {
      if (FI[loc]) return FI[loc];
      const s = snapOf(loc); if (s) return FI.folder;
      if (loc === 'C:\\') return FI.driveC; if (DRIVES[loc]) return FI.driveD;
      return LIBI[lc(loc)] || FI.folder;
    }
    function pathText(loc) { const s = snapOf(loc); if (s) return `\\\\localhost\\${s.path[0]}$\\${gmt(s.t)}${s.path.slice(2)}`; return isPath(loc) ? loc : locName(loc); }
    function upOf(loc) { const s = snapOf(loc); if (s) return parentPath(s.path) || 'thispc'; if (isPath(loc)) return isRoot(loc) ? 'thispc' : parentPath(loc); return null; }
    function parseLoc(w, s) {
      s = String(s ?? '').trim().replace(/^"(.*)"$/, '$1').replace(/\//g, '\\');
      const k = lc(s);
      if (!s) return null;
      if (k === 'home' || k === 'quick access' || k === 'shell:home') return 'home';
      if (k === 'this pc' || k === 'thispc' || k === 'computer' || k === 'my computer' || k === 'shell:mycomputerfolder') return 'thispc';
      if (k === 'network' || k === 'shell:networkplacesfolder') return 'network';
      if (k === 'gallery') return 'gallery';
      if (LIB.map(lc).includes(k)) return USERDIR + '\\' + LIB[LIB.map(lc).indexOf(k)];
      let m = /^\\\\([^\\]+)(?:\\([^\\]*))?(.*)$/.exec(s);
      if (m) {
        if (!['dc01', 'dc01.mochi.local', 'localhost', '127.0.0.1', '.'].includes(lc(m[1]))) return null;
        if (!m[2]) return canon(w, 'D:\\Shares');
        const dm = /^([a-z])\$$/i.exec(m[2]); if (dm) return canon(w, dm[1] + ':\\' + m[3]);
        const share = Object.keys(w.files || {}).find(p => lc(base(p)) === lc(m[2]));
        return share ? canon(w, share + m[3]) : null;
      }
      m = /^([a-z]):(\\.*)?$/i.exec(s);
      if (m) return canon(w, m[1] + ':\\' + (m[2] || ''));
      if (isPath(S.loc)) return canon(w, join(S.loc, s));
      return null;
    }
    function expandTo(loc) {
      const s = snapOf(loc); const p = s ? s.path : loc;
      if (!isPath(p)) return;
      S.exp.add('thispc');
      for (let q = parentPath(p); q; q = parentPath(q)) S.exp.add(q);
    }

    // ---------- items ----------
    const fileItem = (folder, f, pre) => ({ kind: 'file', key: (pre || '') + join(folder, f.name), name: f.name, folder, t: f.t, size: f.size, note: !!f.note, snap: pre === 'snap|' });
    const dirItem = (d, folder, pre) => ({ kind: 'dir', key: (pre || '') + d.path, name: d.name, path: d.path, folder, t: d.t });
    function matcher(q) {
      q = q.trim(); if (!q) return () => true;
      if (/[*?]/.test(q)) {
        const re = new RegExp('^' + q.split('').map(c => c === '*' ? '.*' : c === '?' ? '.' : c.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('') + '$', 'i');
        return n => re.test(n);
      }
      const k = lc(q); return n => lc(n).includes(k);
    }
    function snapItems(w, loc) { const s = snapOf(loc), F = s && w.files && w.files[s.path], sn = F && F.snaps.find(x => x.t === s.t); return sn ? sn.files.map(f => fileItem(s.path, f, 'snap|')) : []; }
    function searchItems(w) {
      const m = matcher(S.q), out = [];
      if (isSnap(S.loc)) return snapItems(w, S.loc).filter(x => m(x.name));
      for (const r of scopeRoots()) walkAll(w, r, x => { if (x.kind === 'dir') { if (m(x.d.name)) out.push(dirItem(x.d, x.folder)); } else if (m(x.f.name)) out.push(fileItem(x.folder, x.f)); });
      return out;
    }
    function recentItems(w) {
      const out = [], seen = new Set();
      const add = (folder, f) => { const k = lc(join(folder, f.name)); if (seen.has(k)) return; seen.add(k); out.push(Object.assign(fileItem(folder, f, 'rec|'), { rec: true })); };
      for (const p of S.recent) { const i = p.lastIndexOf('\\'), F = w.files && w.files[p.slice(0, i)], f = F && F.files.find(x => x.name === p.slice(i + 1)); if (f) add(p.slice(0, i), f); }
      const all = [];
      for (const [k, F] of Object.entries(w.files || {})) for (const f of F.files) if (!f.note && !/\.crumbled$/i.test(f.name) && f.t < BOOT - HOUR) all.push([k, f]);
      all.sort((a, b) => b[1].t - a[1].t).slice(0, 4).forEach(([k, f]) => add(k, f));
      return out.slice(0, 20);
    }
    function computeItems() {
      const w = W();
      if (isPath(S.loc) && !canon(w, S.loc)) { S.loc = 'home'; S.q = ''; sq.value = ''; }
      if (isSnap(S.loc)) { const s = snapOf(S.loc), F = w.files && w.files[s.path]; if (!F || !F.snaps.some(x => x.t === s.t)) { S.loc = 'home'; S.q = ''; sq.value = ''; } }
      if (S.q.trim() && S.loc !== 'gallery' && S.loc !== 'network') { mode = 'list'; items = sorted(searchItems(w)); }
      else if (S.loc === 'home') {
        mode = 'home';
        const qa = S.sec.qa ? S.qa.filter(p => canon(w, p)).map(p => { const c = canon(w, p); return Object.assign(dirItem({ name: base(c), path: c, t: newest(w, c) }, parentPath(c), 'qa|'), { qa: true }); }) : [];
        items = qa.concat(S.sec.rec ? recentItems(w) : []);
      } else if (S.loc === 'thispc') { mode = 'thispc'; items = S.sec.drv ? Object.keys(DRIVES).map(r => ({ kind: 'drive', key: r, path: r, name: driveName(r), t: 0 })) : []; }
      else if (S.loc === 'gallery' || S.loc === 'network') { mode = S.loc; items = []; }
      else if (isSnap(S.loc)) { mode = 'list'; items = sorted(snapItems(w, S.loc)); }
      else { mode = 'list'; items = sorted(subdirs(w, S.loc).map(d => dirItem(d, S.loc)).concat(((w.files && w.files[S.loc]) || { files: [] }).files.map(f => fileItem(S.loc, f)))); }
      const keys = new Set(items.map(x => x.key));
      S.sel = new Set([...S.sel].filter(k => keys.has(k)));
      if (S.focus && !keys.has(S.focus)) S.focus = null;
      if (S.anchor && !keys.has(S.anchor)) S.anchor = null;
    }
    function sorted(arr) {
      const { col, dir } = S.sort;
      const key = { name: x => x.name, date: x => x.t, type: x => typeName(x), size: x => x.kind === 'dir' ? -1 : x.size, folder: x => x.folder }[col] || (x => x.name);
      const nat = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
      return arr.slice().sort((a, b) => {
        if (a.kind !== b.kind) return (a.kind === 'dir' ? -1 : 1) * dir;
        const A = key(a), B = key(b);
        return ((typeof A === 'number' ? A - B : nat(A, B)) || nat(a.name, b.name)) * dir;
      });
    }
    const byKey = k => items.find(x => x.key === k) || null;
    const selItems = () => items.filter(x => S.sel.has(x.key));
    const recursive = () => S.q.trim() && (scopeRoots().length > 1 || scopeRoots().some(r => subdirs(W(), r).length));
    const canDelete = xs => xs.length > 0 && mode === 'list' && xs.every(x => x.kind === 'file' && !x.snap && W().files && W().files[x.folder]);
    function dispName(x) { if (x.kind !== 'file' || S.ext) return x.name; const t = ftype(x.name); return EXT[t[2]] ? x.name.slice(0, -(t[2].length + 1)) : x.name; }
    function iconOf(x) { if (x.kind === 'drive') return x.key === 'C:\\' ? FI.driveC : FI.driveD; if (x.kind === 'dir') return LIBI[lc(x.path)] || FI.folder; return FI[ftype(x.name)[1]] || FI.blank; }
    function folderCol(x) { const p = parentPath(x.folder); return p ? `${base(x.folder)} (${isRoot(p) ? p.slice(0, 2) : p})` : base(x.folder); }

    // ---------- rendering ----------
    function renderTabs() { const t = S.q.trim() ? `${S.q.trim()} - Search Results in ${locName(S.loc)}` : locName(S.loc); tabT.textContent = t; tabT.title = t; tabI.innerHTML = S.q.trim() ? CI.search : locIcon(S.loc); }
    function crumbs() {
      if (S.q.trim()) return [[null, `Search Results in ${locName(S.loc)}`]];
      const s = snapOf(S.loc), p = s ? s.path : S.loc;
      if (!isPath(p)) return [[S.loc, locName(S.loc)]];
      const out = [['thispc', 'This PC']]; let cur = p.slice(0, 3); out.push([cur, driveName(cur)]);
      for (const seg of p.slice(3).split('\\').filter(Boolean)) { cur = join(cur, seg); out.push([cur, seg]); }
      if (s) out[out.length - 1] = [S.loc, locName(S.loc)];
      return out;
    }
    function renderAddr() {
      const set = (c, on) => { const b = fx.querySelector(`.fx-nb[data-cmd="${c}"]`); b.disabled = !on; };
      set('back', S.back.length); set('fwd', S.fwd.length); set('up', !!upOf(S.loc) && !S.q.trim());
      if (S.edit) {
        if (!bcEl.querySelector('input')) { bcEl.innerHTML = `<i class="fx-bci">${locIcon(S.loc)}</i><input class="fx-bcin" type="text" spellcheck="false" autocomplete="off" aria-label="Address" value="${esc(pathText(S.loc))}">`; }
        bcEl.classList.add('edit');
      } else {
        bcEl.classList.remove('edit');
        const cr = crumbs();
        bcEl.innerHTML = `<i class="fx-bci" data-bc="edit">${S.q.trim() ? CI.search : locIcon(S.loc)}</i><button class="fx-bcc" data-cc="" aria-label="Locations" title="">${CHEV_R}</button>` +
          cr.map(([k, n], i) => `<span class="fx-crw${i === cr.length - 1 ? ' last' : ''}"><button class="fx-cr" ${k ? `data-go="${enc(k)}"` : 'disabled'} title="${esc(n)}">${esc(n)}</button>${i < cr.length - 1 || (k && isPath(k) && subdirs(W(), k).length && !S.q.trim()) ? `<button class="fx-bcc" data-cc="${enc(k || '')}" aria-label="Folders in ${esc(n)}">${CHEV_R}</button>` : ''}</span>`).join('') +
          `<span class="fx-bcfill" data-bc="edit"></span>`;
      }
      sq.placeholder = `Search ${locName(S.loc)}`;
      if (document.activeElement !== sq && sq.value !== S.q) sq.value = S.q;
      sqx.hidden = !sq.value;
    }
    function renderCmd() {
      const xs = selItems(), list = mode === 'list';
      const b = (cmd, icon, label, o) => `<button class="fx-cb${o && o.lbl ? ' fx-wl' : ''}" data-cmd="${cmd}" aria-label="${esc(label)}" title="${esc(o && o.tip || label)}"${o && o.dis ? ' disabled' : ''}>${icon}${o && o.lbl ? `<span>${esc(label)}</span>` : ''}${o && o.dd ? `<i class="fx-dd">${CHEV_D}</i>` : ''}</button>`;
      cmdEl.innerHTML = b('m:new', CI.new, 'New', { lbl: 1, dd: 1, dis: !isPath(S.loc) || !!S.q.trim(), tip: 'Create a new item in the current location.' }) + '<span class="fx-vs"></span>' +
        b('cut', CI.cut, 'Cut', { dis: 1, tip: 'Cut (Ctrl+X)' }) + b('copy', CI.copy, 'Copy', { dis: 1, tip: 'Copy (Ctrl+C)' }) + b('paste', CI.paste, 'Paste', { dis: 1, tip: 'Paste (Ctrl+V)' }) +
        b('rename', CI.rename, 'Rename', { dis: 1, tip: 'Rename (F2)' }) + b('share', CI.share, 'Share', { dis: 1 }) + b('del', CI.del, 'Delete', { dis: !canDelete(xs), tip: 'Delete (Del)' }) + '<span class="fx-vs"></span>' +
        b('m:sort', CI.sort, 'Sort', { lbl: 1, dd: 1, dis: !list, tip: 'Sort and group options' }) + b('m:view', CI.view, 'View', { lbl: 1, dd: 1, dis: !list, tip: 'Layout and view options' }) + '<span class="fx-vs"></span>' +
        b('m:more', CI.more, 'See more', {}) + '<span class="fx-cbsp"></span>' + b('detailspane', CI.details, 'Details', { lbl: 1, dis: 1, tip: 'Details pane (Alt+Shift+P)' });
    }
    function navNodes() {
      const w = W(), out = [];
      out.push({ k: 'home', loc: 'home', name: 'Home', icon: FI.home, d: 0 }, { k: 'gallery', loc: 'gallery', name: 'Gallery', icon: FI.gallery, d: 0 }, SEP);
      for (const p of S.qa) { const c = canon(w, p); if (c) out.push({ k: 'qa|' + c, loc: c, name: base(c), icon: LIBI[lc(c)] || FI.folder, d: 0, pin: true }); }
      out.push(SEP, { k: 'thispc', loc: 'thispc', name: 'This PC', icon: FI.thispc, d: 0, kids: true });
      const walk = (p, d) => { const subs = subdirs(w, p); out.push({ k: p, loc: p, name: base(p), icon: p === 'C:\\' ? FI.driveC : DRIVES[p] ? FI.driveD : (LIBI[lc(p)] || FI.folder), d, kids: subs.length > 0 }); if (S.exp.has(p)) subs.forEach(s => walk(s.path, d + 1)); };
      if (S.exp.has('thispc')) Object.keys(DRIVES).forEach(r => walk(r, 1));
      out.push({ k: 'network', loc: 'network', name: 'Network', icon: FI.network, d: 0, kids: false });
      return out;
    }
    function navCur(nodes) { const s = snapOf(S.loc), l = s ? s.path : S.loc; return (nodes.find(n => !n.sep && n.k === l) || nodes.find(n => !n.sep && n.loc === l) || {}).k; }
    function renderNav() {
      const nodes = navNodes(), cur = navCur(nodes);
      navEl._nodes = nodes;
      navEl.innerHTML = nodes.map(n => n.sep ? '<div class="fx-nsep" role="separator"></div>' :
        `<div class="fx-tn${n.k === cur ? ' sel' : ''}${n.k === navEl._fk ? ' fk' : ''}" data-k="${enc(n.k)}" role="treeitem" style="--d:${n.d}"${n.kids ? ` aria-expanded="${S.exp.has(n.k)}"` : ''}><b class="fx-tw" data-tw>${n.kids ? (S.exp.has(n.k) ? CHEV_D : CHEV_R) : ''}</b><i class="fx-tni">${n.icon}</i><span>${esc(n.name)}</span>${n.pin ? `<em class="fx-pin">${CI.pin}</em>` : ''}</div>`).join('');
      fx.classList.toggle('nonav', !S.navPane);
    }
    const cls = x => (S.sel.has(x.key) ? ' sel' : '') + (S.focus === x.key ? ' fk' : '');
    function detailsHTML(list, cols, sortable) {
      const tw = cols.reduce((a, c) => a + S.colw[c], 0);
      const head = `<div class="fx-dh" role="row" style="grid-template-columns:${cols.map(c => S.colw[c] + 'px').join(' ')} 1fr">${cols.map(c => `<div class="fx-hc${c === 'size' ? ' r' : ''}${sortable && S.sort.col === c ? ' on' : ''}" ${sortable ? `data-col="${c}"` : ''} role="columnheader"><span>${COLN[c]}</span>${sortable && S.sort.col === c ? `<i class="fx-sa">${S.sort.dir > 0 ? CHEV_U : CHEV_D}</i>` : ''}<b class="fx-rz" data-rz="${c}"></b></div>`).join('')}<div class="fx-hc fill"></div></div>`;
      const cell = (c, x) => c === 'name' ? `<i class="fx-ic">${iconOf(x)}</i><span>${esc(dispName(x))}</span>` : c === 'date' ? esc(fmtDate(x.t)) : c === 'type' ? esc(typeName(x)) : c === 'size' ? (x.kind === 'file' ? num(x.size) + ' KB' : '') : c === 'folder' ? esc(folderCol(x)) : c === 'loc' ? esc(x.folder) : '';
      const rows = list.map(x => `<div class="fx-r${cls(x)}" data-k="${enc(x.key)}" role="option" aria-selected="${S.sel.has(x.key)}" style="grid-template-columns:${cols.map(c => S.colw[c] + 'px').join(' ')} 1fr">${cols.map(c => `<div class="fx-c c-${c}"${c === 'name' ? ` title="${esc(x.name)}"` : ''}>${cell(c, x)}</div>`).join('')}<div class="fx-c"></div></div>`).join('');
      return `<div class="fx-det${S.compact ? ' compact' : ''}" style="min-width:${tw + 16}px">${head}<div class="fx-rows">${rows}</div></div>`;
    }
    function gridHTML(list) {
      const v = S.view === 'list' ? 's' : S.view === 'content' ? 'tiles' : S.view;
      return `<div class="fx-grid v-${v}${S.compact ? ' compact' : ''}">${list.map(x => `<div class="fx-gi${cls(x)}" data-k="${enc(x.key)}" role="option" aria-selected="${S.sel.has(x.key)}" title="${esc(x.name)}"><i class="fx-gic">${iconOf(x)}</i><span class="fx-gt"><span class="fx-gn">${esc(dispName(x))}</span>${v === 'tiles' ? `<small>${esc(typeName(x))}</small>${x.kind === 'file' ? `<small>${num(x.size)} KB</small>` : ''}` : ''}</span></div>`).join('')}</div>`;
    }
    const secHTML = (k, title, body) => `<section class="fx-hsec"><button class="fx-hs" data-hs="${k}" aria-expanded="${S.sec[k]}"><i>${S.sec[k] ? CHEV_D : CHEV_R}</i><span>${title}</span></button>${S.sec[k] ? body : ''}</section>`;
    function homeHTML() {
      const qa = items.filter(x => x.qa), rec = items.filter(x => x.rec);
      const tiles = `<div class="fx-qa">${qa.map(x => `<div class="fx-qt${cls(x)}" data-k="${enc(x.key)}" role="option" aria-selected="${S.sel.has(x.key)}"><i class="fx-qi">${iconOf(x)}</i><span class="fx-qn"><b>${esc(x.name)}</b><small>${lc(x.folder) === lc(USERDIR) ? 'Stored locally' : esc(x.folder)}</small></span><em class="fx-pin">${CI.pin}</em></div>`).join('')}</div>`;
      const recent = rec.length ? detailsHTML(rec, ['name', 'date', 'loc'], false) : '<p class="fx-hint">After you\'ve opened some files, we\'ll show the most recent ones here.</p>';
      return `<div class="fx-home">${secHTML('qa', 'Quick access', tiles)}${secHTML('fav', 'Favorites', '<p class="fx-hint">After you\'ve favorited some files, we\'ll show them here.</p>')}${secHTML('rec', 'Recent', recent)}</div>`;
    }
    function pcHTML() {
      const drives = `<div class="fx-drives">${items.map(x => { const D = DRIVES[x.key], used = (D.total - D.free) / D.total; return `<div class="fx-dr${cls(x)}" data-k="${enc(x.key)}" role="option" aria-selected="${S.sel.has(x.key)}"><i class="fx-dri">${iconOf(x)}</i><span class="fx-drn"><b>${esc(x.name)}</b><span class="fx-cap"><span style="width:${(used * 100).toFixed(1)}%"></span></span><small>${D.free} GB free of ${D.total} GB</small></span></div>`; }).join('')}</div>`;
      return `<div class="fx-pc">${secHTML('drv', 'Devices and drives', drives)}</div>`;
    }
    function renderView() {
      const st = viewEl.scrollTop, sl = viewEl.scrollLeft;
      let html;
      if (mode === 'home') html = homeHTML();
      else if (mode === 'thispc') html = pcHTML();
      else if (mode === 'gallery') html = '<p class="fx-empty">Photos in your Pictures folder show up here.</p>';
      else if (mode === 'network') html = '';
      else if (!items.length) html = `<p class="fx-empty">${S.q.trim() ? 'No items match your search.' : 'This folder is empty.'}</p>`;
      else html = S.view === 'details' ? detailsHTML(items, ['name', 'date', 'type', 'size'].concat(recursive() ? ['folder'] : []), true) : gridHTML(items);
      viewEl.innerHTML = html + '<div class="fx-band" hidden></div>';
      viewEl.scrollTop = st; viewEl.scrollLeft = sl;
      viewEl.classList.toggle('fx-snapv', isSnap(S.loc));
      barEl.hidden = mode !== 'network';
      if (mode === 'network') barEl.innerHTML = `<i>${MBI.info}</i><span>Network discovery is turned off. Network computers and devices are not visible. Click to change...</span>`;
    }
    function renderStatus() {
      const n = items.length, xs = selItems();
      st1.textContent = mode === 'network' || mode === 'gallery' ? '0 items' : `${num(n)} item${n === 1 ? '' : 's'}`;
      if (xs.length) {
        const files = xs.every(x => x.kind === 'file');
        st2.textContent = `${num(xs.length)} item${xs.length === 1 ? '' : 's'} selected` + (files ? '  ' + fmtBytes(xs.reduce((a, x) => a + bytesOf(x.size), 0)) : '');
        st2.hidden = false;
      } else { st2.textContent = ''; st2.hidden = true; }
      fx.querySelectorAll('.fx-vb').forEach(b => b.classList.toggle('on', b.dataset.cmd === 'view:' + (S.view === 'details' ? 'details' : 'l') && (S.view === 'details' || S.view === 'l')));
    }
    function paintSel() {
      viewEl.querySelectorAll('[data-k]').forEach(el => { const k = dec(el.dataset.k), on = S.sel.has(k); el.classList.toggle('sel', on); el.classList.toggle('fk', S.focus === k); el.setAttribute('aria-selected', on); });
      renderStatus();
      const del = cmdEl.querySelector('[data-cmd="del"]'); if (del) del.disabled = !canDelete(selItems());
    }
    function renderAll() { computeItems(); renderTabs(); renderAddr(); renderCmd(); renderNav(); renderView(); renderStatus(); }
    function scrollToKey(k) {
      const el = viewEl.querySelector(`[data-k="${CSS.escape(enc(k))}"]`); if (!el) return;
      const vr = viewEl.getBoundingClientRect(), r = el.getBoundingClientRect(), head = viewEl.querySelector('.fx-dh'), hh = head ? head.offsetHeight : 0;
      if (r.top < vr.top + hh) viewEl.scrollTop -= vr.top + hh - r.top; else if (r.bottom > vr.bottom) viewEl.scrollTop += r.bottom - vr.bottom;
    }

    // ---------- navigation ----------
    function go(loc, opt) {
      opt = opt || {};
      if (!loc) return;
      closeMenus();
      if (!opt.hist && (loc !== S.loc || S.q)) { S.back.push(S.loc); S.fwd = []; if (S.back.length > 50) S.back.shift(); }
      S.loc = loc; S.q = ''; S.qRead = false; sq.value = ''; S.sel.clear(); S.focus = null; S.anchor = null; S.edit = false;
      expandTo(loc);
      readLoc(loc);
      renderAll();
      viewEl.scrollTop = 0; viewEl.scrollLeft = 0;
      if (opt.selKey && byKey(opt.selKey)) { S.sel.add(opt.selKey); S.focus = S.anchor = opt.selKey; paintSel(); scrollToKey(opt.selKey); }
      if (opt.focus !== false) viewEl.focus({ preventScroll: true });
    }
    function back() { if (!S.back.length) return; const from = S.loc; S.fwd.push(S.loc); go(S.back.pop(), { hist: true, selKey: from }); }
    function fwd() { if (!S.fwd.length) return; S.back.push(S.loc); go(S.fwd.pop(), { hist: true }); }
    function up() { const p = upOf(S.loc); if (p && !S.q.trim()) { const s = snapOf(S.loc); go(p, { selKey: s ? s.path : S.loc }); } }
    function refresh() { if (S.q.trim()) readSearch(); else readLoc(S.loc); renderAll(); }
    let qTimer = 0;
    function applySearch() {
      clearTimeout(qTimer);
      const was = !!S.q.trim();
      S.q = sq.value;
      if (!S.q.trim()) { S.qRead = false; if (was) renderAll(); else renderAddr(); return; }
      if (!S.qRead) { readSearch(); S.qRead = true; }
      S.sel.clear(); S.focus = S.anchor = null;
      renderAll();
    }
    function clearSearch() { clearTimeout(qTimer); sq.value = ''; S.q = ''; S.qRead = false; S.sel.clear(); renderAll(); }
    function editAddr() { S.edit = true; renderAddr(); const inp = bcEl.querySelector('input'); if (inp) { inp.focus(); inp.select(); } }
    function endEdit() { if (!S.edit) return; S.edit = false; renderAddr(); }

    // ---------- selection ----------
    function selectOnly(k) { S.sel = new Set(k ? [k] : []); S.focus = S.anchor = k; paintSel(); }
    function toggleSel(k) { if (S.sel.has(k)) S.sel.delete(k); else S.sel.add(k); S.focus = S.anchor = k; paintSel(); }
    function rangeTo(k, add) {
      const a = items.findIndex(x => x.key === (S.anchor || k)), b = items.findIndex(x => x.key === k);
      if (!add) S.sel.clear();
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 0) S.sel.add(items[i].key);
      S.focus = k; if (!S.anchor) S.anchor = k; paintSel();
    }
    function selectAll() { S.sel = new Set(items.map(x => x.key)); if (!S.focus && items.length) S.focus = items[0].key; paintSel(); }
    function invertSel() { S.sel = new Set(items.filter(x => !S.sel.has(x.key)).map(x => x.key)); paintSel(); }

    // ---------- actions ----------
    function openItem(x) {
      if (!x) return;
      if (x.kind === 'dir' || x.kind === 'drive') { go(x.path); return; }
      if (!x.snap) { const p = join(x.folder, x.name); S.recent = [p].concat(S.recent.filter(r => r !== p)).slice(0, 20); }
      if (/\.txt$/i.test(x.name)) notepad(x); else noApp(x);
    }
    function openSel() { const xs = selItems(); if (!xs.length) return; const d = xs.find(x => x.kind !== 'file'); if (d) { openItem(d); return; } xs.slice(0, 8).forEach(openItem); }
    function deleteSel(xs) {
      xs = xs || selItems(); if (!canDelete(xs)) return;
      const w = W(), idx = items.findIndex(i => xs.includes(i));
      for (const x of xs) SEC.fileDelete(w, x.folder, x.name, 'gui');
      S.sel.clear();
      changed();
      const next = items[Math.min(idx, items.length - 1)];
      if (next) { S.focus = S.anchor = next.key; paintSel(); scrollToKey(next.key); }
      viewEl.focus({ preventScroll: true });
    }
    function copyPath(xs) { xs = xs || selItems(); if (!xs.length) return; copyText(xs.map(x => `"${x.kind === 'file' ? join(x.folder, x.name) : x.path}"`).join('\r\n')); }
    function isPinned(p) { return S.qa.some(q => lc(q) === lc(p)); }
    function togglePin(p) { if (!p) return; if (isPinned(p)) S.qa = S.qa.filter(q => lc(q) !== lc(p)); else S.qa.push(p); renderAll(); }
    function propsFor(x) {
      if (!x) { if (isPath(S.loc)) folderProps(S.loc); return; }
      if (x.kind === 'file') fileProps(x); else if (x.kind === 'dir' || x.kind === 'drive') folderProps(x.path);
    }
    function help() { if (host.help) host.help('explorer'); }

    // ---------- menus (Windows 11 style, plus the classic "Show more options" menu) ----------
    let MS = null, lastClose = { el: null, t: 0 };
    function closeMenus() {
      if (MS && MS.anchor) { MS.anchor.classList.remove('on'); lastClose = { el: MS.anchor, t: Date.now() }; }
      menus.innerHTML = ''; MS = null;
    }
    function bounds() { const r = (host.layer || document.documentElement).getBoundingClientRect(); return r.width ? r : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }; }
    function menuPanel(list, x, y, level, classic) {
      const el = document.createElement('div');
      el.className = classic ? 'xm fx-cm' : 'fx-m'; el.setAttribute('role', 'menu'); el.tabIndex = -1;
      if (classic) {
        el.innerHTML = list.map((it, i) => it.sep ? '<div class="xms" role="separator"></div>' : `<button class="xmi" role="menuitem" data-i="${i}"${it.dis ? ' disabled aria-disabled="true"' : ''}><span class="xck">${it.check ? '&#10003;' : it.radio ? '&#9679;' : ''}</span><span class="xml"${it.bold ? ' style="font-weight:600"' : ''}>${esc(it.label)}</span><span class="xma">${it.sub ? CHEV_R : ''}</span></button>`).join('');
      } else {
        const top = list.top ? `<div class="fx-mtop">${list.top.map((t, i) => `<button class="fx-mti" data-t="${i}" aria-label="${esc(t.label)}" title="${esc(t.label)}"${t.dis ? ' disabled' : ''}>${t.icon}</button>`).join('')}</div>` : '';
        el.innerHTML = top + list.map((it, i) => it.sep ? '<div class="fx-ms" role="separator"></div>' : `<button class="fx-mi" role="menuitem${it.radio ? 'radio' : it.check != null && !it.icon ? 'checkbox' : ''}" data-i="${i}"${it.dis ? ' disabled aria-disabled="true"' : ''}><i class="fx-mic">${it.icon || (it.check || it.radio ? (it.radio ? DOT : CHECK) : '')}</i><span class="fx-ml">${esc(it.label)}</span>${it.key ? `<span class="fx-mk">${esc(it.key)}</span>` : ''}${it.sub ? `<i class="fx-ma">${CHEV_R}</i>` : ''}</button>`).join('');
      }
      el._list = list; el._level = level; el._classic = !!classic;
      menus.appendChild(el);
      const B = bounds();
      el.style.left = clamp(x, B.left + 2, B.right - el.offsetWidth - 2) + 'px';
      el.style.top = clamp(y, B.top + 2, B.bottom - el.offsetHeight - 2) + 'px';
      el.style.maxHeight = (B.bottom - B.top - 8) + 'px';
      return el;
    }
    function openMenu(list, x, y, tg, o) {
      closeMenus(); o = o || {};
      MS = { levels: [], tg: tg || {}, anchor: o.anchor || null, classic: !!o.classic };
      const p = menuPanel(list, x, y, 0, o.classic); MS.levels.push(p);
      if (o.anchor) o.anchor.classList.add('on');
      if (o.focusFirst) { const f = p.querySelector('[data-i]:not([disabled])'); if (f) f.focus(); else p.focus(); } else p.focus();
    }
    function closeLevels(n) { while (MS && MS.levels.length > n) MS.levels.pop().remove(); }
    function openSub(btn) {
      const panel = btn.closest('.fx-m, .xm'), lvl = panel._level, it = panel._list[+btn.dataset.i];
      closeLevels(lvl + 1);
      if (!it || !it.sub || btn.disabled) return null;
      const b = btn.getBoundingClientRect(), B = bounds();
      const p = menuPanel(it.sub, b.right - 2, b.top - 4, lvl + 1, panel._classic);
      if (b.right + p.offsetWidth > B.right) p.style.left = Math.max(B.left + 2, b.left - p.offsetWidth + 2) + 'px';
      p._from = btn; MS.levels.push(p);
      return p;
    }
    function pickMenu(btn) {
      const panel = btn.closest('.fx-m, .xm');
      if (btn.dataset.t != null) { const t = panel._list.top[+btn.dataset.t]; if (!t || btn.disabled) return; const tg = MS && MS.tg; closeMenus(); run(t.id, tg); return; }
      const it = panel._list[+btn.dataset.i];
      if (!it || btn.disabled) return;
      if (it.sub) { const p = openSub(btn); if (p) { const f = p.querySelector('[data-i]:not([disabled])'); if (f) f.focus(); } return; }
      const tg = MS && MS.tg; closeMenus();
      if (it.id) run(it.id, tg);
    }
    menus.addEventListener('mouseover', e => {
      const b = e.target.closest('[data-i]'); if (!b || !MS) return;
      if (!b.disabled) b.focus({ preventScroll: true });
      const panel = b.closest('.fx-m, .xm'), it = panel._list[+b.dataset.i];
      if (it && it.sub && !b.disabled) { if (!MS.levels[panel._level + 1] || MS.levels[panel._level + 1]._from !== b) openSub(b); }
      else closeLevels(panel._level + 1);
    });
    menus.addEventListener('click', e => { const b = e.target.closest('[data-i], [data-t]'); if (b) pickMenu(b); });
    menus.addEventListener('contextmenu', e => e.preventDefault());
    menus.addEventListener('keydown', e => {
      if (!MS) return;
      const panel = e.target.closest('.fx-m, .xm') || MS.levels[MS.levels.length - 1];
      const btns = [...panel.querySelectorAll('[data-i]:not([disabled])')], i = btns.indexOf(document.activeElement), k = e.key;
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); const n = btns[(i + (k === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length] || btns[0]; if (n) n.focus(); }
      else if (k === 'ArrowRight') { e.preventDefault(); const b = btns[i]; const it = b && panel._list[+b.dataset.i]; if (it && it.sub) pickMenu(b); }
      else if (k === 'ArrowLeft') { e.preventDefault(); if (panel._level > 0) { const from = panel._from; closeLevels(panel._level); if (from) from.focus(); } }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); if (panel._level > 0) { const from = panel._from; closeLevels(panel._level); if (from) from.focus(); } else { const a = MS.anchor; closeMenus(); (a || viewEl).focus({ preventScroll: true }); } }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (btns[i]) pickMenu(btns[i]); }
      else if (k === 'Tab') e.preventDefault();
    });
    const outside = e => { if (MS && !menus.contains(e.target)) closeMenus(); };
    document.addEventListener('pointerdown', outside, true);

    const sortItems = () => [['name', 'Name'], ['date', 'Date modified'], ['type', 'Type'], ['size', 'Size']].concat(recursive() ? [['folder', 'Folder']] : [])
      .map(([c, l]) => ({ id: 'sort:' + c, label: l, radio: S.sort.col === c })).concat([SEP, { id: 'dir:1', label: 'Ascending', radio: S.sort.dir > 0 }, { id: 'dir:-1', label: 'Descending', radio: S.sort.dir < 0 }, SEP,
        { label: 'Group by', sub: [{ label: '(None)', radio: true, dis: true }, { label: 'Name', dis: true }, { label: 'Date modified', dis: true }, { label: 'Type', dis: true }, { label: 'Size', dis: true }] }]);
    const showItems = () => [{ id: 'navpane', label: 'Navigation pane', check: S.navPane }, { label: 'Details pane', dis: true }, { label: 'Preview pane', dis: true }, SEP, { label: 'Item check boxes', dis: true }, { id: 'ext', label: 'File name extensions', check: S.ext }, { label: 'Hidden items', dis: true }];
    const viewItems = () => VIEWS.map(([v, l]) => ({ id: 'view:' + v, label: l, radio: S.view === v })).concat([SEP, { id: 'compact', label: 'Compact view', check: S.compact }, { label: 'Show', sub: showItems() }]);
    const newItems = () => [{ label: 'Folder', icon: FI.folder, dis: true }, { label: 'Shortcut', icon: CI.openwith, dis: true }, SEP, { label: 'Bitmap image', icon: FI.img, dis: true }, { label: 'Rich Text Document', icon: FI.word, dis: true }, { label: 'Text Document', icon: FI.txt, dis: true }, { label: 'Compressed (zipped) Folder', icon: CI.zip, dis: true }];
    function moreItems() {
      const p = isPath(S.loc) && !S.q.trim() ? S.loc : null;
      return [{ label: 'Undo', icon: CI.undo, key: 'Ctrl+Z', dis: true }, { id: 'pin', label: p && isPinned(p) ? 'Unpin from Quick access' : 'Pin to Quick access', icon: p && isPinned(p) ? CI.unpin : CI.pin, dis: !p }, SEP,
        { id: 'selall', label: 'Select all', icon: CI.selall, key: 'Ctrl+A', dis: !items.length }, { id: 'selnone', label: 'Select none', icon: CI.selnone, dis: !S.sel.size }, { id: 'selinv', label: 'Invert selection', icon: CI.selinv, dis: !items.length }, SEP,
        { id: 'props', label: 'Properties', icon: CI.props, key: 'Alt+Enter', dis: !S.sel.size && !p }, { label: 'Options', icon: CI.options, dis: true }];
    }
    function itemMenu(xs, x, y, classic) {
      const f = xs[0], tg = { items: xs };
      const multi = xs.length > 1, dirs = xs.every(i => i.kind !== 'file'), del = canDelete(xs);
      if (classic) {
        const list = f.kind === 'file'
          ? [{ id: 'open', label: 'Open', bold: true }, SEP, { label: 'Restore previous versions', dis: true }, SEP, { label: 'Send to', sub: [{ label: 'Compressed (zipped) folder', dis: true }], dis: true }, SEP, { label: 'Cut', dis: true }, { label: 'Copy', dis: true }, SEP, { label: 'Create shortcut', dis: true }, { id: 'del', label: 'Delete', dis: !del }, { label: 'Rename', dis: true }, SEP, { id: 'props', label: 'Properties' }]
          : [{ id: 'open', label: 'Open', bold: true }, { label: 'Open in new window', dis: true }, { id: 'pin', label: isPinned(f.path) ? 'Unpin from Quick access' : 'Pin to Quick access', dis: multi || f.kind === 'drive' }, { id: 'restorepv', label: 'Restore previous versions', dis: multi }, { label: 'Include in library', sub: [], dis: true }, { label: 'Give access to', sub: [], dis: true }, { id: 'copypath', label: 'Copy as path' }, { label: 'Send to', sub: [], dis: true }, SEP, { label: 'Cut', dis: true }, { label: 'Copy', dis: true }, SEP, { label: 'Create shortcut', dis: true }, { label: 'Delete', dis: true }, { label: 'Rename', dis: true }, SEP, { id: 'props', label: 'Properties' }];
        openMenu(list, x, y, tg, { classic: true, focusFirst: true }); return;
      }
      const top = [{ id: 'cut', label: 'Cut', icon: CI.cut, dis: true }, { id: 'copy', label: 'Copy', icon: CI.copy, dis: true }, { id: 'rename', label: 'Rename', icon: CI.rename, dis: true }, { id: 'share', label: 'Share', icon: CI.share, dis: true }, { id: 'del', label: 'Delete', icon: CI.del, dis: !del }];
      let list;
      if (!dirs) list = [{ id: 'open', label: 'Open', icon: iconOf(f), key: 'Enter' }, { label: 'Open with', icon: CI.openwith, sub: [{ label: 'Search the Microsoft Store', dis: true }, { label: 'Choose another app', dis: true }], dis: true }, SEP,
        { label: 'Compress to ZIP file', icon: CI.zip, dis: true }, { id: 'copypath', label: 'Copy as path', icon: CI.path, key: 'Ctrl+Shift+C' }, { id: 'props', label: 'Properties', icon: CI.props, key: 'Alt+Enter' }, SEP, { id: 'more', label: 'Show more options', icon: CI.showmore }];
      else list = [{ id: 'open', label: 'Open', icon: CI.open, key: 'Enter' }, { label: 'Open in new tab', icon: CI.open, dis: true }, { label: 'Open in new window', icon: CI.open, dis: true },
        { id: 'pin', label: !multi && f.path && isPinned(f.path) ? 'Unpin from Quick access' : 'Pin to Quick access', icon: !multi && f.path && isPinned(f.path) ? CI.unpin : CI.pin, dis: multi || f.kind === 'drive' },
        { id: 'restorepv', label: 'Restore previous versions', icon: CI.restore, dis: multi }, SEP,
        { label: 'Compress to ZIP file', icon: CI.zip, dis: true }, { id: 'copypath', label: 'Copy as path', icon: CI.path, key: 'Ctrl+Shift+C' }, { id: 'props', label: 'Properties', icon: CI.props, key: 'Alt+Enter' }, SEP,
        { label: 'Open in Terminal', icon: CI.terminal, dis: true }, SEP, { id: 'more', label: 'Show more options', icon: CI.showmore }];
      list.top = top;
      openMenu(list, x, y, Object.assign(tg, { x, y }));
    }
    function bgMenu(x, y, classic) {
      const can = mode === 'list';
      if (classic) {
        openMenu([{ label: 'View', sub: viewItems(), dis: !can }, { label: 'Sort by', sub: sortItems(), dis: !can }, { label: 'Group by', sub: [], dis: true }, { id: 'refresh', label: 'Refresh' }, SEP, { label: 'Customize this folder...', dis: true }, SEP,
          { label: 'Paste', dis: true }, { label: 'Paste shortcut', dis: true }, { label: 'Undo', dis: true }, SEP, { label: 'Give access to', sub: [], dis: true }, SEP, { label: 'New', sub: [], dis: true }, SEP, { id: 'props', label: 'Properties', dis: !isPath(S.loc) }], x, y, { items: [] }, { classic: true, focusFirst: true });
        return;
      }
      const list = [{ label: 'View', icon: CI.view, sub: viewItems(), dis: !can }, { label: 'Sort by', icon: CI.sort, sub: sortItems(), dis: !can }, { label: 'Group by', icon: CI.list, sub: [], dis: true }, SEP,
        { label: 'Undo', icon: CI.undo, key: 'Ctrl+Z', dis: true }, SEP, { label: 'New', icon: CI.new, sub: newItems(), dis: !isPath(S.loc) || !!S.q.trim() }, SEP,
        { id: 'props', label: 'Properties', icon: CI.props, key: 'Alt+Enter', dis: !isPath(S.loc) }, SEP, { label: 'Open in Terminal', icon: CI.terminal, dis: true }, SEP, { id: 'morebg', label: 'Show more options', icon: CI.showmore }];
      list.top = [{ label: 'Paste', icon: CI.paste, dis: true }];
      openMenu(list, x, y, { items: [], x, y });
    }
    function navMenu(n, x, y) {
      if (!n || n.sep) return;
      const p = isPath(n.loc) ? n.loc : null;
      if (!p) { openMenu([{ id: 'go:' + n.loc, label: 'Open', icon: CI.open, key: 'Enter' }, { label: 'Open in new tab', icon: CI.open, dis: true }, { label: 'Open in new window', icon: CI.open, dis: true }, SEP, { label: 'Pin to Quick access', icon: CI.pin, dis: true }, SEP, { label: 'Properties', icon: CI.props, dis: true }], x, y, { items: [] }); return; }
      const it = DRIVES[p] ? { kind: 'drive', key: p, path: p, name: driveName(p) } : { kind: 'dir', key: p, path: p, name: base(p), folder: parentPath(p) };
      itemMenu([it], x, y);
    }
    function crumbMenu(btn) {
      const k = dec(btn.dataset.cc || ''), w = W(), r = btn.getBoundingClientRect();
      let list;
      if (!k) list = [['home', 'Home', FI.home], ['gallery', 'Gallery', FI.gallery], ['thispc', 'This PC', FI.thispc], ['network', 'Network', FI.network]].map(([l, n, ic]) => ({ id: 'go:' + l, label: n, icon: ic }));
      else if (k === 'thispc') list = Object.keys(DRIVES).map(d => ({ id: 'go:' + d, label: driveName(d), icon: d === 'C:\\' ? FI.driveC : FI.driveD }));
      else list = subdirs(w, k).map(d => ({ id: 'go:' + d.path, label: d.name, icon: LIBI[lc(d.path)] || FI.folder }));
      if (!list.length) return;
      openMenu(list, r.left - 8, r.bottom + 2, {}, { anchor: btn, focusFirst: true });
    }
    function cmdMenu(btn) {
      const which = btn.dataset.cmd.slice(2), r = btn.getBoundingClientRect();
      if (lastClose.el === btn && Date.now() - lastClose.t < 250) return;
      const list = which === 'new' ? newItems() : which === 'sort' ? sortItems() : which === 'view' ? viewItems() : moreItems();
      openMenu(list, which === 'more' ? r.right - 220 : r.left, r.bottom + 2, { items: selItems() }, { anchor: btn, focusFirst: true });
    }

    function run(id, tg) {
      tg = tg || {};
      const xs = tg.items && tg.items.length ? tg.items : selItems();
      if (tg.pv) { const { d, o } = tg.pv; if (d.pvT != null && !d.closed) { if (id === '_pvopen') o.open(d.pvT); else if (id === '_pvrestore') o.restore(d.pvT); } return; }
      if (id.startsWith('go:')) { go(id.slice(3)); return; }
      if (id.startsWith('sort:')) { S.sort.col = id.slice(5); renderAll(); return; }
      if (id.startsWith('dir:')) { S.sort.dir = +id.slice(4); renderAll(); return; }
      if (id.startsWith('view:')) { S.view = id.slice(5); renderView(); renderStatus(); return; }
      switch (id) {
        case 'back': back(); break;
        case 'fwd': fwd(); break;
        case 'up': up(); break;
        case 'refresh': refresh(); break;
        case 'closetab': if (host.close) host.close(); break;
        case 'clearq': clearSearch(); sq.focus(); break;
        case 'open': if (tg.items && tg.items.length) { const d = xs.find(x => x.kind !== 'file'); if (d) openItem(d); else xs.slice(0, 8).forEach(openItem); } else openSel(); break;
        case 'del': deleteSel(xs); break;
        case 'copypath': copyPath(xs); break;
        case 'props': propsFor(xs[0]); break;
        case 'pin': { const f = xs[0]; togglePin(f ? f.path : isPath(S.loc) ? S.loc : null); break; }
        case 'restorepv': { const f = xs[0]; if (f && f.path) folderProps(f.path, 'Previous Versions'); break; }
        case 'more': itemMenu(xs, tg.x || 0, tg.y || 0, true); break;
        case 'morebg': bgMenu(tg.x || 0, tg.y || 0, true); break;
        case 'selall': selectAll(); viewEl.focus(); break;
        case 'selnone': S.sel.clear(); paintSel(); break;
        case 'selinv': invertSel(); break;
        case 'compact': S.compact = !S.compact; renderView(); break;
        case 'navpane': S.navPane = !S.navPane; renderNav(); break;
        case 'ext': S.ext = !S.ext; renderView(); break;
        case 'help': help(); break;
        default: break;
      }
    }

    // ---------- Win32 dialog boxes (Properties, message boxes) ----------
    const DLGS = [], PROPD = new Map();
    function dialog(o) {
      const el = document.createElement('div');
      el.className = 'xd' + (o.cls ? ' ' + o.cls : '');
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', o.title);
      const btns = o.buttons === undefined ? [['ok', 'OK', { def: true }], ['cancel', 'Cancel']] : o.buttons;
      el.innerHTML = `<div class="xd-t"><span class="xd-tt">${esc(o.title)}</span><button class="xd-tb xd-x" data-b="_x" aria-label="Close" title="Close">${XSVG}</button></div>
        <div class="xd-b">${o.body}</div>${btns && btns.length ? `<div class="xd-f">${btns.map(([k, l, f]) => `<button class="xb${f && f.def ? ' def' : ''}" data-b="${k}"${f && f.dis ? ' disabled' : ''}>${l}</button>`).join('')}</div>` : ''}`;
      if (o.width) el.style.width = typeof o.width === 'number' ? o.width + 'px' : o.width;
      const d = { el, o, owner: o.owner || null, close: () => closeDlg(d), q: s => el.querySelector(s), qa: s => [...el.querySelectorAll(s)] };
      if (host.popup) host.popup(el); else document.body.appendChild(el);
      position(d, el.querySelector('.xd-t'));
      if (o.modal !== false) block(d);
      DLGS.push(d);
      el.addEventListener('click', e => {
        if (e.target.matches('input[data-ro]')) { e.preventDefault(); return; }
        const b = e.target.closest('[data-b]'); if (!b || b.disabled) return;
        e.preventDefault();
        const k = b.dataset.b;
        if (k === '_x') { const c = el.querySelector('.xd-f [data-b=cancel], .xd-f [data-b=close]'); if (c && !c.disabled) c.click(); else closeDlg(d); return; }
        const r = o.onButton ? o.onButton(k, d, b) : undefined;
        if (r === false) return;
        if (['ok', 'cancel', 'yes', 'no', 'close'].includes(k) || r === true) closeDlg(d);
      });
      el.addEventListener('keydown', e => {
        if (o.onKey && o.onKey(e, d) === false) { e.stopPropagation(); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const c = el.querySelector('.xd-f [data-b=cancel], .xd-f [data-b=close], .xd-f [data-b=no]'); if (c) c.click(); else closeDlg(d); return; }
        if (e.key === 'Enter') { const t = e.target; if (!(t.tagName === 'BUTTON' || t.tagName === 'TEXTAREA')) { const def = el.querySelector('.xd-f .xb.def:not([disabled])'); if (def) { e.preventDefault(); def.click(); } } }
        e.stopPropagation();
      });
      drag(el, el.querySelector('.xd-t'));
      if (o.onOpen) o.onOpen(d);
      setTimeout(() => { if (d.closed) return; const f = el.querySelector('[autofocus]') || el.querySelector('.xd-f .xb.def') || el; if (f.focus) f.focus(); }, 20);
      return d;
    }
    function position(d) {
      const el = d.el, par = el.parentElement; if (!par) return;
      const pr = par.getBoundingClientRect(), or = (d.owner ? d.owner.el : fx).getBoundingClientRect();
      const ww = el.offsetWidth, hh = el.offsetHeight;
      let x = or.left - pr.left + (or.width - ww) / 2, y = or.top - pr.top + Math.max(10, (or.height - hh) / 2.6);
      if (d.o && d.o.modal === false) { const n = DLGS.filter(z => z.o.modal === false && !z.closed).length; x += n * 22; y += n * 22; }
      el.style.left = Math.round(clamp(x, 4, Math.max(4, pr.width - ww - 4))) + 'px';
      el.style.top = Math.round(clamp(y, 4, Math.max(4, pr.height - hh - 4))) + 'px';
    }
    function drag(el, bar) {
      bar.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('button')) return;
        e.preventDefault(); bar.setPointerCapture(e.pointerId);
        const pr = el.parentElement.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop;
        const mv = ev => { el.style.left = clamp(ox + ev.clientX - sx, -el.offsetWidth + 80, pr.width - 60) + 'px'; el.style.top = clamp(oy + ev.clientY - sy, 0, pr.height - 28) + 'px'; };
        const upf = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', upf); bar.removeEventListener('pointercancel', upf); };
        bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', upf); bar.addEventListener('pointercancel', upf);
      });
    }
    function block(d) {
      const tgt = d.owner ? d.owner.el : fx;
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
      const next = d.owner && !d.owner.closed ? d.owner.el.querySelector('.xd-f .xb.def') : null;
      if (next) next.focus(); else if (!d.owner && !DLGS.some(x => x.o.modal !== false)) viewEl.focus({ preventScroll: true });
    }
    function msg(text, opt) {
      opt = opt || {};
      const paras = String(text).split('\n').map(p => p.trim() ? `<p>${esc(p)}</p>` : '').join('');
      return dialog({
        title: opt.title || 'File Explorer', cls: 'xmsg fx-msg', owner: opt.owner, width: 'auto',
        body: `<div class="xmsg-m">${opt.icon === null ? '' : `<i class="xmsg-i">${MBI[opt.icon || 'info']}</i>`}<div class="xmsg-tx">${paras}</div></div>${opt.hint ? `<div class="kiwi"><b>&#9825; Kiwi's tip</b> <span>(not part of Windows)</span><p>${esc(opt.hint)}</p></div>` : ''}`,
        buttons: opt.buttons || [['ok', 'OK', { def: true }]], onButton: opt.onButton, onClose: opt.onClose,
      });
    }
    function noApp(x) {
      const crumbled = /\.crumbled$/i.test(x.name);
      msg('This file does not have an app associated with it for performing this action. Please install an app or, if one is already installed, create an association in the Default Apps Settings page.',
        { title: join(x.folder, x.name), icon: 'err', hint: crumbled ? 'The .crumbled files are scrambled by ransomware, so nothing can open them, and renaming them won\'t unscramble them. The clean copies are still in the folder\'s Previous Versions.' : null });
    }
    const tabsHTML = names => `<div class="xtabs" data-rows="1"><div class="xtr" role="tablist">${names.map(t => `<button class="xtab" data-tab="${esc(t)}" role="tab">${esc(t)}</button>`).join('')}</div></div>`;
    function wireTabs(d, first, onShow) {
      const strip = d.q('.xtabs'), names = [...strip.querySelectorAll('.xtab')].map(b => b.dataset.tab);
      const show = name => {
        if (!names.includes(name)) name = names[0];
        strip.querySelectorAll('.xtab').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        d.qa('.xpg').forEach(p => { p.hidden = p.dataset.pg !== name; });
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
    function raiseDlg(d) { d.el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); const t = d.el.querySelector('.xtab.on') || d.el; if (t.focus) t.focus(); }

    // ---------- Properties ----------
    const kv = rows => `<div class="fx-kv">${rows.map(([k, v, raw]) => `<span class="fx-k">${esc(k)}</span><span class="fx-v">${raw ? v : esc(v)}</span>`).join('')}</div>`;
    const HR = '<div class="fx-hr"></div>';
    const created = (p, t) => Math.min(t, BOOT - 300 * DAY) - (hash(p) % 900) * 60000 - (hash(p + '#') % 40) * DAY;
    const attrs = folder => `<div class="fx-kv"><span class="fx-k">Attributes:</span><span class="fx-v"><label class="xc"><input type="checkbox" data-ro${folder ? ' data-ind' : ''}><span>Read-only${folder ? ' (Only applies to files in folder)' : ''}</span></label><span class="fx-attr2"><label class="xc"><input type="checkbox" data-ro><span>Hidden</span></label><button class="xb" disabled>Advanced...</button></span></span></div>`;
    const PRINC = [['CREATOR OWNER', 'CREATOR OWNER', 'co'], ['SYSTEM', 'SYSTEM', 'full'], ['Administrators', 'Administrators (MOCHI\\Administrators)', 'full'], ['Users', 'Users (MOCHI\\Users)', 'users']];
    const PERMS_D = ['Full control', 'Modify', 'Read & execute', 'List folder contents', 'Read', 'Write', 'Special permissions'];
    const PERMS_F = ['Full control', 'Modify', 'Read & execute', 'Read', 'Write', 'Special permissions'];
    const allow = (kind, p) => kind === 'full' ? p !== 'Special permissions' : kind === 'co' ? p === 'Special permissions' : ['Read & execute', 'List folder contents', 'Read', 'Special permissions'].includes(p);
    const USERI = svg('<circle cx="6" cy="5" r="2.6" fill="#5c8fd6"/><path d="M1.5 13.5c.4-3 2.2-4.6 4.5-4.6s4.1 1.6 4.5 4.6z" fill="#5c8fd6"/><circle cx="11" cy="6" r="2.1" fill="#8db5ea"/><path d="M8.6 13.5c.2-2.3 1.2-3.7 2.4-3.9 1.8 0 3.3 1.3 3.5 3.9z" fill="#8db5ea"/>');
    function securityPage(obj, kind) {
      const perms = kind === 'file' ? PERMS_F : PERMS_D;
      const table = i => `<table class="fx-perm"><thead><tr><th>Permissions for ${esc(PRINC[i][0])}</th><th>Allow</th><th>Deny</th></tr></thead><tbody>${perms.map(p => `<tr><td>${esc(p)}</td><td>${allow(PRINC[i][2], p) ? CHECK : ''}</td><td></td></tr>`).join('')}</tbody></table>`;
      return `<div class="xpg" data-pg="Security"><div class="xrow"><span class="xl">Object name:</span><input class="xt" readonly value="${esc(obj)}"></div>
        <span class="xl">Group or user names:</span><div class="xlist fx-acl" tabindex="0"><table><tbody>${PRINC.map((p, i) => `<tr data-pi="${i}"${i === 1 ? ' class="sel"' : ''}><td><span class="nm"><i class="ic">${USERI}</i><span>${esc(p[1])}</span></span></td></tr>`).join('')}</tbody></table></div>
        <div class="xrow sp"><span>To change permissions, click Edit.</span><button class="xb" disabled>Edit...</button></div>
        <div class="fx-permw">${table(1)}</div>
        <div class="xrow sp"><span>For special permissions or advanced settings,<br>click Advanced.</span><button class="xb" disabled>Advanced</button></div></div>`;
    }
    function wireAcl(d, kind) {
      const box = d.q('.fx-acl'); if (!box) return;
      const perms = kind === 'file' ? PERMS_F : PERMS_D;
      const pick = i => { box.querySelectorAll('tr').forEach(r => r.classList.toggle('sel', +r.dataset.pi === i)); d.q('.fx-permw').innerHTML = `<table class="fx-perm"><thead><tr><th>Permissions for ${esc(PRINC[i][0])}</th><th>Allow</th><th>Deny</th></tr></thead><tbody>${perms.map(p => `<tr><td>${esc(p)}</td><td>${allow(PRINC[i][2], p) ? CHECK : ''}</td><td></td></tr>`).join('')}</tbody></table>`; box._i = i; };
      box._i = 1;
      box.addEventListener('pointerdown', e => { const r = e.target.closest('tr[data-pi]'); if (r) pick(+r.dataset.pi); });
      box.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); pick(clamp(box._i + (e.key === 'ArrowDown' ? 1 : -1), 0, PRINC.length - 1)); } });
    }
    function pvGroup(t) {
      const d0 = new Date(); d0.setHours(0, 0, 0, 0); const day0 = d0.getTime();
      const dt = new Date(t); dt.setHours(0, 0, 0, 0);
      const diff = Math.round((day0 - dt.getTime()) / DAY);
      if (diff <= 0) return 'Today';
      if (diff === 1) return 'Yesterday';
      const wk0 = day0 - d0.getDay() * DAY;
      if (t >= wk0) return 'Earlier this week';
      if (t >= wk0 - 7 * DAY) return 'Last week';
      if (dt.getMonth() === d0.getMonth() && dt.getFullYear() === d0.getFullYear()) return 'Earlier this month';
      const lm = new Date(d0.getFullYear(), d0.getMonth() - 1, 1).getTime();
      if (t >= lm) return 'Last month';
      if (dt.getFullYear() === d0.getFullYear()) return 'Earlier this year';
      return 'A long time ago';
    }
    function pvRows(list, name) { // list: [{t}] newest first
      const groups = [];
      for (const s of list) { const g = pvGroup(s.t); const last = groups[groups.length - 1]; if (last && last.g === g) last.items.push(s); else groups.push({ g, items: [s] }); }
      return groups.map(g => `<tr class="fx-gh"><td colspan="3"><span>${esc(g.g)} (${g.items.length})</span></td></tr>` + g.items.map(s => `<tr data-t="${s.t}"><td><span class="nm"><i class="ic">${name.icon}</i><span>${esc(name.label)}</span></span></td><td>${esc(fmtDate(s.t))}</td><td class="fill"></td></tr>`).join('')).join('');
    }
    const splitBtn = (k, label) => `<button class="xb fx-spb" data-b="${k}" disabled><span class="fx-spl">${label}</span><span class="fx-spa" data-b="${k}-m">${CHEV_D}</span></button>`;
    function pvPage(kind, versions, label, icon) {
      const rows = versions.length ? pvRows(versions, { label, icon }) : '';
      return `<div class="xpg" data-pg="Previous Versions"><div class="fx-pvh"><i class="fx-big">${icon}<b class="fx-clock">${CI.restore}</b></i><p>Previous versions come from File History or from restore points.</p></div>
        <span class="xl">${kind === 'file' ? 'File' : 'Folder'} versions:</span>
        <div class="xlist fx-pvl" tabindex="0"><table><thead><tr><th style="width:150px">Name</th><th style="width:130px">Date modified</th><th class="fill"></th></tr></thead><tbody>${rows}</tbody></table>${rows ? '' : '<p class="empty">There are no previous versions available.</p>'}</div>
        <div class="fx-pvb">${splitBtn('pvopen', 'Open')}${splitBtn('pvrestore', 'Restore')}</div></div>`;
    }
    function wirePV(d, o) { // o: { versions(), canRestore, open(t), restore(t) }
      const box = d.q('.fx-pvl'); if (!box) return;
      const sync = () => { const has = d.pvT != null; d.q('[data-b="pvopen"]').disabled = !has; d.q('[data-b="pvrestore"]').disabled = !has || !o.canRestore; };
      const pick = t => { d.pvT = t; box.querySelectorAll('tr[data-t]').forEach(r => r.classList.toggle('sel', +r.dataset.t === t)); sync(); };
      box.addEventListener('pointerdown', e => { const r = e.target.closest('tr[data-t]'); if (r) pick(+r.dataset.t); });
      box.addEventListener('dblclick', e => { const r = e.target.closest('tr[data-t]'); if (r) o.open(+r.dataset.t); });
      box.addEventListener('keydown', e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault(); e.stopPropagation();
        const ts = [...box.querySelectorAll('tr[data-t]')].map(r => +r.dataset.t); if (!ts.length) return;
        const i = ts.indexOf(d.pvT); pick(ts[clamp(i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1), 0, ts.length - 1)]);
      });
      d.pvSync = sync; sync();
    }
    function pvButton(k, d, b, o) {
      if (k === 'pvopen-m' || k === 'pvrestore-m') {
        const r = b.getBoundingClientRect(), main = k === 'pvopen-m';
        if (b.closest('button').disabled) return false;
        openMenu(main ? [{ id: '_pvopen', label: 'Open' }, { label: 'Open in File History', dis: true }] : [{ id: '_pvrestore', label: 'Restore', dis: !o.canRestore }, { label: 'Restore To...', dis: true }], r.left - 60, r.bottom + 1, { pv: { d, o } }, { classic: true, focusFirst: true });
        return false;
      }
      if (k === 'pvopen' && d.pvT != null) { o.open(d.pvT); return false; }
      if (k === 'pvrestore' && d.pvT != null && o.canRestore) { o.restore(d.pvT); return false; }
      return undefined;
    }
    function folderProps(path, tab) {
      const key = 'p|' + path, old = PROPD.get(key);
      if (old && !old.closed) { if (tab && old.showTab) old.showTab(tab); raiseDlg(old); return; }
      const w = W(), drive = !!DRIVES[path], name = drive ? driveName(path) : base(path), icon = drive ? (path === 'C:\\' ? FI.driveC : FI.driveD) : (LIBI[lc(path)] || FI.folder);
      const st = folderStats(w, path), share = shareOf(w, path);
      const t = newest(w, path), tabs = drive ? ['General', 'Sharing', 'Security', 'Previous Versions'] : ['General', 'Sharing', 'Security', 'Previous Versions', 'Customize'];
      let general;
      if (drive) {
        const D = DRIVES[path], GB = 1073741824, tot = Math.round(D.total * GB), fr = Math.round(D.free * GB), used = tot - fr;
        general = `<div class="xpg" data-pg="General"><div class="fx-pgh"><i class="fx-big">${icon}</i><input class="xt" value="${esc(D.label)}" readonly></div>${HR}
          ${kv([['Type:', 'Local Disk'], ['File system:', 'NTFS']])}${HR}
          <div class="fx-kv fx-disk"><span class="fx-k"><i class="fx-sw used"></i>Used space:</span><span class="fx-v">${num(used)} bytes</span><span class="fx-v r">${(used / GB).toFixed(1)} GB</span>
          <span class="fx-k"><i class="fx-sw free"></i>Free space:</span><span class="fx-v">${num(fr)} bytes</span><span class="fx-v r">${D.free} GB</span></div>${HR}
          <div class="fx-kv fx-disk"><span class="fx-k">Capacity:</span><span class="fx-v">${num(tot)} bytes</span><span class="fx-v r">${D.total} GB</span></div>
          <div class="fx-pie"><i style="background:conic-gradient(#1f6fbf 0 ${(used / tot * 360).toFixed(1)}deg, #c3c3e6 0)"></i><span>Drive ${path.slice(0, 2)}</span><button class="xb" disabled>Details</button></div>${HR}
          <label class="xc"><input type="checkbox" data-ro><span>Compress this drive to save disk space</span></label><label class="xc"><input type="checkbox" data-ro checked><span>Allow files on this drive to have contents indexed in addition to file properties</span></label></div>`;
      } else {
        general = `<div class="xpg" data-pg="General"><div class="fx-pgh"><i class="fx-big">${icon}</i><input class="xt" value="${esc(name)}" readonly></div>${HR}
          ${kv([['Type:', 'File folder'], ['Location:', parentPath(path)], ['Size:', `${fmtBytes(st.bytes)} (${num(st.bytes)} bytes)`], ['Size on disk:', `${fmtBytes(st.disk)} (${num(st.disk)} bytes)`], ['Contains:', `${num(st.files)} Files, ${num(st.dirs)} Folders`]])}${HR}
          ${kv([['Created:', fmtLong(created(path, t))]])}${HR}${attrs(true)}</div>`;
      }
      const sharing = `<div class="xpg" data-pg="Sharing"><fieldset class="fx-fs"><legend>Network File and Folder Sharing</legend><div class="fx-shr"><i class="fx-big">${icon}</i><div><div>${esc(drive ? `${name}` : name)}</div><div>${share ? 'Shared' : 'Not Shared'}</div></div></div>
          <span class="xl">Network Path:</span><div class="fx-np2">${share ? esc(`\\\\DC01\\${share}`) : 'Not Shared'}</div><button class="xb" disabled>Share...</button></fieldset>
          <fieldset class="fx-fs"><legend>Advanced Sharing</legend><p>Set custom permissions, create multiple shares, and set other advanced sharing options.</p><button class="xb" disabled>Advanced Sharing...</button></fieldset></div>`;
      const custom = drive ? '' : `<div class="xpg" data-pg="Customize"><fieldset class="fx-fs"><legend>What kind of folder do you want?</legend><span class="xl">Optimize this folder for:</span><select class="xs" disabled><option>General items</option></select>
          <label class="xc"><input type="checkbox" data-ro><span>Also apply this template to all subfolders</span></label></fieldset>
          <fieldset class="fx-fs"><legend>Folder pictures</legend><p>Choose a file to show on this folder icon.</p><button class="xb" disabled>Choose File...</button> <button class="xb" disabled>Restore Default</button></fieldset>
          <fieldset class="fx-fs"><legend>Folder icons</legend><p>You can change the folder icon. If you change the icon, it will no longer show a preview of the folder's contents.</p><button class="xb" disabled>Change Icon...</button></fieldset></div>`;
      const versions = () => { const F = W().files && W().files[path]; return F ? F.snaps.slice().sort((a, b) => b.t - a.t) : []; };
      const body = tabsHTML(tabs) + `<div class="xpanel">${general}${sharing}${securityPage(path, 'dir')}${pvPage('dir', versions(), name, icon)}${custom}</div>`;
      const d = dialog({
        title: `${name} Properties`, cls: 'fx-pr', modal: false, body,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }]],
        onButton: (k, dd, b) => pvButton(k, dd, b, pvO),
        onClose: () => PROPD.delete(key),
      });
      const pvO = {
        canRestore: versions().length > 0,
        open: t2 => { go('snap:' + t2 + ':' + path); },
        restore: t2 => {
          msg(`Are you sure you want to restore the previous version of "${name}"? Restoring this version will replace the current files and can't be undone.`, {
            title: 'Previous Versions', icon: 'warn', owner: d, buttons: [['restore', 'Restore', { def: true }], ['cancel', 'Cancel']],
            onButton: k => {
              if (k !== 'restore') return undefined;
              SEC.restoreSnap(W(), path, t2, 'gui');
              changed();
              setTimeout(() => { if (!d.closed) msg('The folder has been successfully restored.', { title: 'Previous Versions', icon: null, owner: d }); }, 0);
              return true;
            },
          });
        },
      };
      d.qa('input[data-ind]').forEach(i => { i.indeterminate = true; });
      wireTabs(d, tab || 'General');
      wireAcl(d, 'dir');
      wirePV(d, pvO);
      PROPD.set(key, d);
      d.path = path;
    }
    function fileProps(x) {
      const full = join(x.folder, x.name), key = 'f|' + (x.snap ? 'snap|' : '') + full, old = PROPD.get(key);
      if (old && !old.closed) { raiseDlg(old); return; }
      const t = ftype(x.name), b = bytesOf(x.size), cr = created(full, x.t), icon = FI[t[1]] || FI.blank;
      const general = `<div class="xpg" data-pg="General"><div class="fx-pgh"><i class="fx-big">${icon}</i><input class="xt" value="${esc(x.name)}" readonly></div>${HR}
        ${kv([['Type of file:', `${t[0]}${t[2] ? ` (.${t[2]})` : ''}`], ['Opens with:', `<span class="fx-ow"><i class="ic">${CI.openwith}</i><span>Pick an app</span><button class="xb" disabled>Change...</button></span>`, true]])}${HR}
        ${kv([['Location:', x.folder], ['Size:', `${fmtBytes(b)} (${num(b)} bytes)`], ['Size on disk:', `${fmtBytes(onDisk(b))} (${num(onDisk(b))} bytes)`]])}${HR}
        ${kv([['Created:', fmtLong(cr)], ['Modified:', fmtLong(x.t)], ['Accessed:', fmtLong(Math.max(x.t, BOOT - 2 * HOUR))]])}${HR}${attrs(false)}</div>`;
      const details = `<div class="xpg" data-pg="Details"><div class="xlist fx-dl"><table><thead><tr><th style="width:130px">Property</th><th>Value</th></tr></thead><tbody>
        <tr class="fx-gh"><td colspan="2"><span>File</span></td></tr>${[['Name', x.name], ['Item type', t[0]], ['Folder path', x.folder], ['Date created', fmtDate(cr)], ['Date modified', fmtDate(x.t)], ['Size', fmtBytes(b)], ['Attributes', 'A'], ['Owner', 'MOCHI\\Administrators'], ['Computer', 'DC01 (this PC)']].map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}
        </tbody></table></div><p class="fx-lnk"><a class="xa" aria-disabled="true">Remove Properties and Personal Information</a></p></div>`;
      const versions = () => { const F = W().files && W().files[x.folder]; return F ? F.snaps.filter(s => s.files.some(f => f.name === x.name)).sort((a, z) => z.t - a.t) : []; };
      const body = tabsHTML(['General', 'Security', 'Details', 'Previous Versions']) + `<div class="xpanel">${general}${securityPage(full, 'file')}${details}${pvPage('file', x.snap ? [] : versions(), x.name, icon)}</div>`;
      const pvO = {
        canRestore: false,
        open: t2 => { const F = W().files[x.folder], s = F && F.snaps.find(z => z.t === t2), f = s && s.files.find(z => z.name === x.name); if (f) openItem(fileItem(x.folder, f, 'snap|')); },
        restore: () => {},
      };
      const d = dialog({
        title: `${x.name} Properties`, cls: 'fx-pr', modal: false, body,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }]],
        onButton: (k, dd, bt) => pvButton(k, dd, bt, pvO),
        onClose: () => PROPD.delete(key),
      });
      wireTabs(d, 'General'); wireAcl(d, 'file'); wirePV(d, pvO);
      PROPD.set(key, d);
    }

    // ---------- Notepad (read-only) ----------
    const NPS = new Map();
    function notepad(x) {
      const key = x.key, old = NPS.get(key);
      if (old && old.isConnected) { old.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); old.querySelector('textarea').focus(); return; }
      const text = noteText(x);
      const el = document.createElement('div');
      el.className = 'fx-np'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `${x.name} - Notepad`);
      el.innerHTML = `<div class="fx-npt"><i class="fx-npi">${NPICON}</i><div class="fx-nptab"><span>${esc(x.name)}</span><button class="fx-npx" data-np="close" aria-label="Close tab">${XSVG}</button></div><button class="fx-npadd" aria-label="Add new tab" disabled>${sc('<path d="M8 3v10M3 8h10"/>')}</button><span class="fx-npsp"></span>
        <button class="fx-npb" data-np="min" aria-label="Minimize">${svg('<path d="M3 8h10" stroke="currentColor"/>')}</button><button class="fx-npb" data-np="max" aria-label="Maximize">${svg('<rect x="3.5" y="3.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor"/>')}</button><button class="fx-npb x" data-np="close" aria-label="Close">${XSVG}</button></div>
        <div class="fx-npm"><span>File</span><span>Edit</span><span>View</span><span class="fx-npsp"></span><i class="fx-npg">${CI.options}</i></div>
        <textarea class="fx-npta" readonly spellcheck="false" wrap="off" aria-label="Text editor"></textarea>
        <div class="fx-nps"><span class="fx-nppos">Ln 1, Col 1</span><span>${num(text.length)} characters</span><span class="fx-npsp"></span><span>100%</span><span>Windows (CRLF)</span><span>UTF-8</span></div>`;
      const ta = el.querySelector('textarea'); ta.value = text.replace(/\r\n/g, '\n');
      if (host.popup) host.popup(el); else document.body.appendChild(el);
      const par = el.parentElement.getBoundingClientRect(), or = fx.getBoundingClientRect();
      const ww = Math.min(620, par.width - 16), hh = Math.min(470, par.height - 16);
      el.style.width = ww + 'px'; el.style.height = hh + 'px';
      const n = [...NPS.values()].filter(e => e.isConnected).length;
      el.style.left = Math.round(clamp(or.left - par.left + (or.width - ww) / 2 + 30 + n * 24, 4, Math.max(4, par.width - ww - 4))) + 'px';
      el.style.top = Math.round(clamp(or.top - par.top + 40 + n * 24, 4, Math.max(4, par.height - hh - 4))) + 'px';
      const pos = () => { const v = ta.value.slice(0, ta.selectionStart).split('\n'); el.querySelector('.fx-nppos').textContent = `Ln ${v.length}, Col ${v[v.length - 1].length + 1}`; };
      ta.addEventListener('keyup', pos); ta.addEventListener('click', pos);
      const close = () => { el.remove(); NPS.delete(key); viewEl.focus({ preventScroll: true }); };
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-np]'); if (!b) return;
        if (b.dataset.np === 'close') close();
        else if (b.dataset.np === 'max') el.classList.toggle('max');
        else if (b.dataset.np === 'min') close();
      });
      el.addEventListener('keydown', e => { if (e.key === 'w' && e.ctrlKey) { e.preventDefault(); close(); } e.stopPropagation(); });
      el.querySelector('.fx-npt').addEventListener('dblclick', e => { if (!e.target.closest('button')) el.classList.toggle('max'); });
      drag(el, el.querySelector('.fx-npt'));
      NPS.set(key, el);
      setTimeout(() => { ta.focus(); ta.setSelectionRange(0, 0); ta.scrollTop = 0; }, 20);
    }
    function closeAll() { DLGS.slice().reverse().forEach(closeDlg); for (const el of NPS.values()) el.remove(); NPS.clear(); closeMenus(); }

    // ---------- events ----------
    fx.addEventListener('click', e => {
      const b = e.target.closest('[data-cmd]'); if (!b || b.disabled) return;
      const c = b.dataset.cmd;
      if (c.startsWith('m:')) { cmdMenu(b); return; }
      run(c);
    });
    // address bar
    bcEl.addEventListener('click', e => {
      if (S.edit) return;
      const g = e.target.closest('[data-go]'); if (g) { const k = dec(g.dataset.go); if (k !== S.loc || S.q.trim()) go(k); return; }
      const c = e.target.closest('[data-cc]'); if (c) { if (lastClose.el === c && Date.now() - lastClose.t < 250) return; crumbMenu(c); return; }
      if (e.target.closest('[data-bc]') || e.target === bcEl) editAddr();
    });
    bcEl.addEventListener('keydown', e => {
      const inp = e.target.closest('input'); if (!inp) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); editAddr(); } return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        const loc = parseLoc(W(), inp.value);
        if (loc) { S.edit = false; go(loc); } else { const v = inp.value.trim(); msg(`Windows can't find '${v}'. Check the spelling and try again.`, { title: 'File Explorer', icon: 'err', onClose: () => { const i2 = bcEl.querySelector('input'); if (i2) { i2.focus(); i2.select(); } } }); }
      } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); S.edit = false; renderAddr(); viewEl.focus(); }
    });
    bcEl.addEventListener('focusout', () => { setTimeout(() => { if (S.edit && !bcEl.contains(document.activeElement) && !DLGS.length) endEdit(); }, 0); });
    // search box
    sq.addEventListener('input', () => { sqx.hidden = !sq.value; clearTimeout(qTimer); qTimer = setTimeout(applySearch, 220); });
    sq.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); applySearch(); if (items.length && !S.sel.size) { S.focus = S.anchor = items[0].key; } viewEl.focus({ preventScroll: true }); paintSel(); }
      else if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); applySearch(); if (items.length && !S.sel.size) selectOnly(items[0].key); viewEl.focus({ preventScroll: true }); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (sq.value) clearSearch(); viewEl.focus(); }
      else if ((e.key === 'a' || e.key === 'A') && e.ctrlKey && sq.value && sq.selectionStart === 0 && sq.selectionEnd === sq.value.length) { e.preventDefault(); applySearch(); viewEl.focus({ preventScroll: true }); selectAll(); }
    });
    // navigation pane
    function navNodeAt(el) { const t = el && el.closest('.fx-tn'); if (!t) return null; const k = dec(t.dataset.k); return (navEl._nodes || []).find(n => n.k === k) || null; }
    navEl.addEventListener('click', e => {
      const n = navNodeAt(e.target); if (!n) return;
      navEl._fk = n.k;
      if (e.target.closest('[data-tw]') && n.kids) { if (S.exp.has(n.k)) S.exp.delete(n.k); else S.exp.add(n.k); renderNav(); return; }
      const s = snapOf(S.loc);
      if (n.loc !== S.loc || S.q.trim() || s) go(n.loc, { focus: false }); else renderNav();
      navEl.focus({ preventScroll: true });
    });
    navEl.addEventListener('dblclick', e => { const n = navNodeAt(e.target); if (n && n.kids && !e.target.closest('[data-tw]')) { if (S.exp.has(n.k)) S.exp.delete(n.k); else S.exp.add(n.k); renderNav(); } });
    navEl.addEventListener('contextmenu', e => { e.preventDefault(); const n = navNodeAt(e.target); if (!n) return; navEl._fk = n.k; renderNav(); navMenu(n, e.clientX, e.clientY); });
    navEl.addEventListener('keydown', e => {
      const nodes = (navEl._nodes || []).filter(n => !n.sep); if (!nodes.length) return;
      let i = nodes.findIndex(n => n.k === (navEl._fk || navCur(navEl._nodes)));
      if (i < 0) i = 0;
      const n = nodes[i], k = e.key;
      const sel = j => { const m = nodes[clamp(j, 0, nodes.length - 1)]; navEl._fk = m.k; go(m.loc, { focus: false }); navEl.focus({ preventScroll: true }); const el = navEl.querySelector(`[data-k="${CSS.escape(enc(m.k))}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); };
      if (k === 'ArrowDown') { e.preventDefault(); sel(i + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); sel(i - 1); }
      else if (k === 'ArrowRight') { e.preventDefault(); if (n.kids && !S.exp.has(n.k)) { S.exp.add(n.k); renderNav(); } else if (n.kids) sel(i + 1); }
      else if (k === 'ArrowLeft') { e.preventDefault(); if (n.kids && S.exp.has(n.k)) { S.exp.delete(n.k); renderNav(); } else { const p = n.k === 'thispc' ? null : isPath(n.k) ? (isRoot(n.k) ? 'thispc' : parentPath(n.k)) : null; const j = p ? nodes.findIndex(m => m.k === p) : -1; if (j >= 0) sel(j); } }
      else if (k === 'Enter') { e.preventDefault(); go(n.loc); }
      else if (k === 'Home') { e.preventDefault(); sel(0); }
      else if (k === 'End') { e.preventDefault(); sel(nodes.length - 1); }
      else if ((k === 'F10' && e.shiftKey) || k === 'ContextMenu') { e.preventDefault(); const el = navEl.querySelector('.fx-tn.sel') || navEl.querySelector('.fx-tn'); const r = el.getBoundingClientRect(); navMenu(n, r.left + 30, r.bottom); }
    });
    // splitter
    splitEl.addEventListener('pointerdown', e => {
      if (e.button !== 0) return; e.preventDefault(); splitEl.setPointerCapture(e.pointerId);
      const sx = e.clientX, w0 = S.navW;
      const mv = ev => { S.navW = clamp(w0 + ev.clientX - sx, 110, Math.max(120, fx.clientWidth - 160)); fx.style.setProperty('--navw', S.navW + 'px'); };
      const upf = () => { splitEl.removeEventListener('pointermove', mv); splitEl.removeEventListener('pointerup', upf); };
      splitEl.addEventListener('pointermove', mv); splitEl.addEventListener('pointerup', upf);
    });
    // items view
    let band = null;
    viewEl.addEventListener('pointerdown', e => {
      const rz = e.target.closest('[data-rz]');
      if (rz && e.button === 0) {
        e.preventDefault(); e.stopPropagation(); rz.setPointerCapture(e.pointerId);
        const c = rz.dataset.rz, sx = e.clientX, w0 = S.colw[c];
        const mv = ev => { S.colw[c] = clamp(w0 + ev.clientX - sx, 40, 900); viewEl.querySelectorAll('.fx-det').forEach(det => { const keys = [...det.querySelectorAll('.fx-dh [data-rz]')].map(z => z.dataset.rz); const tpl = keys.map(k => S.colw[k] + 'px').join(' ') + ' 1fr'; det.querySelectorAll('.fx-dh, .fx-r').forEach(r => { r.style.gridTemplateColumns = tpl; }); det.style.minWidth = keys.reduce((a, k) => a + S.colw[k], 16) + 'px'; }); };
        const upf = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', upf); rz.removeEventListener('pointercancel', upf); };
        rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', upf); rz.addEventListener('pointercancel', upf);
        return;
      }
      if (e.target.closest('.fx-dh') || e.target.closest('[data-hs]')) return;
      const it = e.target.closest('[data-k]');
      if (document.activeElement !== viewEl) viewEl.focus({ preventScroll: true });
      if (it) {
        const k = dec(it.dataset.k);
        if (e.button === 2) { if (!S.sel.has(k)) selectOnly(k); else { S.focus = k; paintSel(); } return; }
        if (e.button !== 0) return;
        if (e.shiftKey) rangeTo(k, e.ctrlKey); else if (e.ctrlKey) toggleSel(k); else if (!S.sel.has(k) || S.sel.size === 1) selectOnly(k); else { S.focus = k; viewEl._pend = k; paintSel(); }
        return;
      }
      if (e.button === 2) { if (!e.ctrlKey && S.sel.size) { S.sel.clear(); paintSel(); } return; }
      if (e.button !== 0) return;
      if (!e.ctrlKey && !e.shiftKey) { S.sel.clear(); paintSel(); }
      if (mode !== 'list' || !items.length) return;
      const vr = viewEl.getBoundingClientRect();
      if (e.clientX > vr.left + viewEl.clientWidth || e.clientY > vr.top + viewEl.clientHeight) return; // on a scroll bar
      const keep = new Set(S.sel), bEl = viewEl.querySelector('.fx-band');
      band = { x0: e.clientX - vr.left + viewEl.scrollLeft, y0: e.clientY - vr.top + viewEl.scrollTop, keep, bEl, id: e.pointerId };
      viewEl.setPointerCapture(e.pointerId);
    });
    viewEl.addEventListener('pointermove', e => {
      if (!band) return;
      const vr = viewEl.getBoundingClientRect(), x1 = e.clientX - vr.left + viewEl.scrollLeft, y1 = e.clientY - vr.top + viewEl.scrollTop;
      const L = Math.min(band.x0, x1), T = Math.min(band.y0, y1), R = Math.max(band.x0, x1), Bm = Math.max(band.y0, y1);
      if (R - L < 3 && Bm - T < 3) return;
      Object.assign(band.bEl.style, { left: L + 'px', top: T + 'px', width: (R - L) + 'px', height: (Bm - T) + 'px' }); band.bEl.hidden = false;
      const sel = new Set(band.keep);
      viewEl.querySelectorAll('[data-k]').forEach(el => {
        const r = el.getBoundingClientRect(), nameEl = el.querySelector('.c-name') || el;
        const nr = nameEl.getBoundingClientRect(), rx = (S.view === 'details' ? nr.left : r.left) - vr.left + viewEl.scrollLeft, ry = r.top - vr.top + viewEl.scrollTop;
        const rw = S.view === 'details' ? nr.width : r.width;
        if (rx < R && rx + rw > L && ry < Bm && ry + r.height > T) sel.add(dec(el.dataset.k));
      });
      S.sel = sel; paintSel();
      if (e.clientY > vr.bottom - 6) viewEl.scrollTop += 12; else if (e.clientY < vr.top + 30) viewEl.scrollTop -= 12;
    });
    const endBand = () => { if (!band) return; band.bEl.hidden = true; band = null; };
    viewEl.addEventListener('pointerup', e => { endBand(); if (viewEl._pend) { const k = viewEl._pend; viewEl._pend = null; if (!e.ctrlKey && !e.shiftKey && e.target.closest('[data-k]') && dec(e.target.closest('[data-k]').dataset.k) === k) selectOnly(k); } });
    viewEl.addEventListener('pointercancel', endBand);
    viewEl.addEventListener('dblclick', e => {
      if (e.target.closest('.fx-dh')) return;
      const it = e.target.closest('[data-k]'); if (it) { const x = byKey(dec(it.dataset.k)); if (x) openItem(x); }
    });
    viewEl.addEventListener('click', e => {
      const hc = e.target.closest('.fx-hc[data-col]');
      if (hc && !e.target.closest('[data-rz]')) { const c = hc.dataset.col; if (S.sort.col === c) S.sort.dir = -S.sort.dir; else S.sort = { col: c, dir: c === 'date' || c === 'size' ? -1 : 1 }; renderAll(); return; }
      const hs = e.target.closest('[data-hs]'); if (hs) { S.sec[hs.dataset.hs] = !S.sec[hs.dataset.hs]; renderAll(); }
    });
    viewEl.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (e.target.closest('.fx-dh') || e.target.closest('[data-hs]')) return;
      const it = e.target.closest('[data-k]');
      if (it) { const xs = selItems(); if (xs.length) itemMenu(xs, e.clientX, e.clientY, e.shiftKey); }
      else bgMenu(e.clientX, e.clientY, e.shiftKey);
    });
    let ta = '', taT = 0;
    function gridCols() {
      if (mode !== 'list' || S.view === 'details') return 1;
      const els = viewEl.querySelectorAll('[data-k]'); if (!els.length) return 1;
      const top = els[0].offsetTop; let c = 0; for (const el of els) { if (el.offsetTop !== top) break; c++; } return c || 1;
    }
    viewEl.addEventListener('keydown', e => {
      const k = e.key, n = items.length;
      if ((k === 'a' || k === 'A') && e.ctrlKey && !e.shiftKey) { e.preventDefault(); selectAll(); return; }
      if (k === 'Enter' && e.altKey) { e.preventDefault(); propsFor(selItems()[0]); return; }
      if (k === 'Enter') { e.preventDefault(); openSel(); return; }
      if (k === 'Delete') { e.preventDefault(); deleteSel(); return; }
      if ((k === 'F10' && e.shiftKey) || k === 'ContextMenu') {
        e.preventDefault();
        const el = S.focus && viewEl.querySelector(`[data-k="${CSS.escape(enc(S.focus))}"]`), vr = viewEl.getBoundingClientRect();
        if (selItems().length && el) { const r = el.getBoundingClientRect(); itemMenu(selItems(), r.left + 24, r.top + r.height / 2, k === 'F10'); } else bgMenu(vr.left + 20, vr.top + 30, k === 'F10');
        return;
      }
      if ((k === 'c' || k === 'C') && e.ctrlKey && e.shiftKey) { e.preventDefault(); copyPath(); return; }
      if (k === ' ' && e.ctrlKey && S.focus) { e.preventDefault(); toggleSel(S.focus); return; }
      if (k === 'Escape') { if (S.q.trim()) { e.preventDefault(); clearSearch(); } return; }
      const cols = gridCols(), page = Math.max(1, Math.floor(viewEl.clientHeight / (S.compact ? 24 : 30)) - 1);
      let d = 0;
      if (k === 'ArrowDown') d = mode === 'home' ? 1 : cols; else if (k === 'ArrowUp') d = mode === 'home' ? -1 : -cols;
      else if (k === 'ArrowRight' && (cols > 1 || mode !== 'list')) d = 1; else if (k === 'ArrowLeft' && (cols > 1 || mode !== 'list')) d = -1;
      else if (k === 'Home') d = -1e6; else if (k === 'End') d = 1e6; else if (k === 'PageDown') d = page * cols; else if (k === 'PageUp') d = -page * cols;
      if (d && n) {
        e.preventDefault();
        const cur = items.findIndex(x => x.key === S.focus);
        const i = cur < 0 ? (d > 0 ? 0 : n - 1) : clamp(cur + d, 0, n - 1), key = items[i].key;
        if (e.shiftKey) rangeTo(key, e.ctrlKey); else if (e.ctrlKey) { S.focus = key; paintSel(); } else selectOnly(key);
        scrollToKey(key); return;
      }
      if (k.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && k !== ' ' && n) {
        clearTimeout(taT); taT = setTimeout(() => { ta = ''; }, 900);
        const same = ta.length === 1 && lc(k) === ta; ta = same ? ta : ta + lc(k);
        const cur = items.findIndex(x => x.key === S.focus), start = ta.length === 1 ? cur + 1 : Math.max(cur, 0);
        for (let j = 0; j < n; j++) { const x = items[(start + j) % n]; if (lc(dispName(x)).startsWith(ta)) { selectOnly(x.key); scrollToKey(x.key); break; } }
      }
    });
    // keys anywhere in the window
    fx.addEventListener('keydown', e => {
      const inField = e.target.matches('input, textarea, select');
      const k = e.key;
      if (k === 'F5' || (e.ctrlKey && (k === 'r' || k === 'R'))) { e.preventDefault(); refresh(); }
      else if (e.altKey && k === 'ArrowLeft') { e.preventDefault(); back(); }
      else if (e.altKey && k === 'ArrowRight') { e.preventDefault(); fwd(); }
      else if (e.altKey && k === 'ArrowUp') { e.preventDefault(); up(); }
      else if (k === 'Backspace' && !inField) { e.preventDefault(); back(); }
      else if ((e.ctrlKey && (k === 'f' || k === 'F' || k === 'e' || k === 'E')) || k === 'F3') { e.preventDefault(); sq.focus(); sq.select(); }
      else if ((e.altKey && (k === 'd' || k === 'D')) || (e.ctrlKey && (k === 'l' || k === 'L')) || k === 'F4') { e.preventDefault(); editAddr(); }
      else if (k === 'F1') { e.preventDefault(); help(); }
      else if (k === 'F2' && !inField) e.preventDefault();
      else if (k === 'Escape' && MS) { e.preventDefault(); closeMenus(); }
    });
    // size
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      const w = fx.clientWidth;
      fx.classList.toggle('narrow', w < 640); fx.classList.toggle('tiny', w < 440); fx.classList.toggle('short', fx.clientHeight < 320);
    }) : null;
    if (ro) ro.observe(fx);
    fx.style.setProperty('--navw', S.navW + 'px');

    renderAll();
    return {
      render() { renderAll(); for (const d of PROPD.values()) if (d.pvSync) d.pvSync(); },
      closeDialogs: closeAll,
      onOpen(arg) {
        if (arg == null || arg === '') return;
        const loc = parseLoc(W(), String(arg));
        if (loc) go(loc);
      },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.explorer = {
    title: 'File Explorer', short: 'File Explorer', icon: APPICON, size: [0.8, 0.82], kind: 'System',
    keywords: ['file explorer', 'explorer', 'explorer.exe', 'files', 'folders', 'this pc', 'shares', 'file share', 'recipes', 'previous versions', 'restore', 'shadow copies'],
    desktop: true, hidden: false, mount,
  };
})();
