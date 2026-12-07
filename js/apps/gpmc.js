// gpmc.js: Group Policy Management (gpmc.msc) and the Group Policy Management Editor, made to look and work
// like the real consoles on Windows Server 2025. What they show comes from the Group Policy part of sec.js,
// and every change goes through a SEC.* helper, so it lands in w.log for the grader.
//   ctx.open('gpmc', arg)  arg is optional: an OU/domain DN selects that container, a GPO id or name selects it under Group Policy Objects.
//   ctx.open('gpme', gpo)  opens the editor on that GPO (id or name). Opening it again with another GPO retargets it.
(function () {
  'use strict';
  window.APPS_EXTRA = window.APPS_EXTRA || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = s => encodeURIComponent(s), dec = s => decodeURIComponent(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const svg = (inner, vb) => `<svg viewBox="0 0 ${vb || 16} ${vb || 16}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  const nk = dn => window.AD.normDN(dn);
  const paras = t => esc(t).replace(/\n/g, '<br>');
  const fmtDate = t => { const d = new Date(t); return `${d.toLocaleDateString('en-US')} ${d.toLocaleTimeString('en-US')}`; };
  const CC = 'Computer Configuration', UC = 'User Configuration', AT = 'Administrative Templates', SS = 'Security Settings';
  const STATUSES = ['All settings enabled', 'User configuration settings disabled', 'Computer configuration settings disabled', 'All settings disabled'];
  const ST_SHORT = { 'All settings enabled': 'Enabled', 'User configuration settings disabled': 'User settings disabled', 'Computer configuration settings disabled': 'Computer settings disabled', 'All settings disabled': 'All settings disabled' };
  const SEP = { sep: true };
  const PREF = { noLinkMsg: false }; // "Do not show this message again" on the GPO link notice (for this session)
  const LIVE = new Set(); // open consoles, so a change in one redraws the other
  let uid = 0;

  // ---------- icons (16 px, classic console look) ----------
  const FOLDER = '<path d="M1 3.2c0-.4.3-.7.7-.7h4.1l1.4 1.5h7.1c.4 0 .7.3.7.7v8.6c0 .4-.3.7-.7.7H1.7c-.4 0-.7-.3-.7-.7z" fill="#dfa52c"/><path d="M1 5.8h14v7.5c0 .4-.3.7-.7.7H1.7c-.4 0-.7-.3-.7-.7z" fill="#ffd45e"/><path d="M1 5.8h14" stroke="#f0bd3c" stroke-width=".6"/>';
  const OUCARD = '<rect x="7" y="7.3" width="6.6" height="5.6" rx=".5" fill="#fff" stroke="#3d6797" stroke-width=".7"/><path d="M8.3 8.9h4M8.3 10.2h4M8.3 11.5h2.6" stroke="#3d6797" stroke-width=".6"/>';
  const U_IN = '<circle cx="8" cy="4.9" r="3" fill="#f4caa0" stroke="#8a5a3c" stroke-width=".6"/><path d="M5 4.5c.2-1.9 1.4-2.8 3-2.8s2.8.9 3 2.8c-.8-.8-1.8-1.1-3-1.1s-2.2.3-3 1.1z" fill="#5a3a22"/><path d="M2.4 15.3c0-3.6 2.5-5.6 5.6-5.6s5.6 2 5.6 5.6z" fill="#3b8ad9" stroke="#1d5ca6" stroke-width=".6"/>';
  const G_IN = '<circle cx="5.3" cy="4.1" r="2.3" fill="#f4caa0" stroke="#8a5a3c" stroke-width=".55"/><path d="M1 11.8c0-2.8 1.9-4.3 4.3-4.3s4.3 1.5 4.3 4.3z" fill="#47a84b" stroke="#2c7a31" stroke-width=".55"/><circle cx="10.6" cy="6.5" r="2.4" fill="#f4caa0" stroke="#8a5a3c" stroke-width=".55"/><path d="M6.1 15.2c0-3 2-4.6 4.5-4.6s4.5 1.6 4.5 4.6z" fill="#3b8ad9" stroke="#1d5ca6" stroke-width=".55"/>';
  const C_IN = '<rect x="1" y="2" width="11.4" height="8.4" rx=".6" fill="#e3e9ef" stroke="#56636f" stroke-width=".7"/><rect x="2.1" y="3.1" width="9.2" height="6.2" fill="#3f9be8"/><path d="M5.2 10.4v1.8h3v-1.8" fill="#a3aeb9"/><path d="M3.8 12.8h5.8" stroke="#56636f" stroke-width="1.1"/><rect x="13" y="4" width="2.4" height="9.4" rx=".3" fill="#ccd4dc" stroke="#56636f" stroke-width=".55"/>';
  const D_IN = '<path d="M8 5v3M4.5 8h7M4.5 8v2M11.5 8v2" stroke="#56636f" stroke-width=".9" fill="none"/><rect x="5.1" y="1" width="5.8" height="4.1" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".7"/><rect x="1.1" y="10" width="6.7" height="4.7" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".7"/><rect x="8.2" y="10" width="6.7" height="4.7" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".7"/>';
  const GPO_IN = '<rect x="3.6" y="2.4" width="9.4" height="10.8" fill="#fff" stroke="#5b6b7b" stroke-width=".8"/><path d="M5.6 5.6h5.4M5.6 7.6h5.4M5.6 9.6h3.6" stroke="#3b7dd8" stroke-width=".9"/><rect x="2.6" y="1.2" width="11.4" height="2.6" rx="1.3" fill="#dfe6ee" stroke="#5b6b7b" stroke-width=".7"/><rect x="2" y="12.2" width="11.4" height="2.6" rx="1.3" fill="#dfe6ee" stroke="#5b6b7b" stroke-width=".7"/>';
  const LINK_OV = '<rect x=".6" y="8.6" width="6.8" height="6.8" fill="#fff" stroke="#4d4d4d" stroke-width=".7"/><path d="M2.4 13.8c0-2.2 1.1-3.4 3.1-3.4" stroke="#0b5cad" stroke-width="1.1" fill="none"/><path d="M4.6 8.9l1.9 1.5-1.9 1.5z" fill="#0b5cad"/>';
  const LOCK_OV = '<path d="M11.2 11.2V10a1.6 1.6 0 0 1 3.2 0v1.2" stroke="#6b6b6b" stroke-width="1" fill="none"/><rect x="10.1" y="11.1" width="5.3" height="4.3" rx=".6" fill="#f2c94c" stroke="#9a7a12" stroke-width=".6"/>';
  const BLOCK_OV = '<circle cx="11.9" cy="11.9" r="3.8" fill="#1f5fbf" stroke="#fff" stroke-width=".7"/><path d="M11.9 9.7v2.9" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/><circle cx="11.9" cy="14.2" r=".75" fill="#fff"/>';
  const FOREST_IN = '<path d="M8 5.6v1.8M4 8.8V7.4h8v1.4" stroke="#56636f" stroke-width=".8" fill="none"/><path d="M8 1l3.2 4.6H4.8z" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".6" stroke-linejoin="round"/><path d="M4 8.6l3 4.6H1z" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".6" stroke-linejoin="round"/><path d="M12 8.6l3 4.6H9z" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".6" stroke-linejoin="round"/>';
  const SITES_IN = '<circle cx="8" cy="8" r="6.3" fill="#e6f2ff" stroke="#2b6cb0" stroke-width=".8"/><ellipse cx="8" cy="8" rx="2.6" ry="6.3" fill="none" stroke="#2b6cb0" stroke-width=".7"/><path d="M1.9 6h12.2M1.9 10h12.2" stroke="#2b6cb0" stroke-width=".7"/>';
  const MODEL_IN = '<rect x="2" y="2" width="12" height="12" rx="1" fill="#fff" stroke="#5b6b7b" stroke-width=".8"/><path d="M4.6 11.6V8.4M7 11.6V5.6M9.4 11.6V7.2M11.8 11.6V4.4" stroke="#2f80d1" stroke-width="1.5"/>';
  const RESULTS_IN = '<rect x="2" y="2" width="12" height="12" rx="1" fill="#fff" stroke="#5b6b7b" stroke-width=".8"/><path d="M4.6 8.2l2.3 2.3 4.6-5" stroke="#1f7a33" stroke-width="1.6" fill="none"/>';
  const SECSET_IN = '<path d="M8 1.1l5.7 2.1v4.2c0 3.6-2.4 6.3-5.7 7.5-3.3-1.2-5.7-3.9-5.7-7.5V3.2z" fill="#4a90e2" stroke="#1f5a9e" stroke-width=".7"/><path d="M8 2.6v10.9c2.5-1.1 4.3-3.3 4.3-6.1V4.2z" fill="#2f73c8"/><circle cx="6.4" cy="7" r="1.7" fill="none" stroke="#ffd45e" stroke-width="1"/><path d="M7.6 8.2l2.8 2.8M9.4 10l.9-.9" stroke="#ffd45e" stroke-width="1"/>';
  const POLICY_IN = '<path d="M3 1.5h6.8L13 4.7V14.5H3z" fill="#fff" stroke="#6b7785" stroke-width=".8"/><path d="M9.8 1.5v3.2H13" fill="#e6ebf0" stroke="#6b7785" stroke-width=".8"/><path d="M5 6.6h4.6M5 8.6h3.4M5 10.6h2.4" stroke="#8b97a3" stroke-width=".8"/><path d="M11.2 8.6l2.7 1v1.9c0 1.6-1.1 2.8-2.7 3.4-1.6-.6-2.7-1.8-2.7-3.4V9.6z" fill="#4a90e2" stroke="#1f5a9e" stroke-width=".5"/>';
  const SETTING_IN = '<rect x="2.5" y="1.5" width="11" height="13" fill="#fff" stroke="#6b7785" stroke-width=".8"/><rect x="2.5" y="1.5" width="11" height="3" fill="#c9d3dd" stroke="#6b7785" stroke-width=".8"/><path d="M4.5 7h7M4.5 9h7M4.5 11h4.6" stroke="#4a7fc0" stroke-width=".8"/>';
  const ico = (inner, ov, dim) => svg((dim ? `<g opacity=".45">${inner}</g>` : inner) + (ov || ''));
  const CHEV_R = svg('<path d="M6 4l4 4-4 4" stroke="currentColor" fill="none" stroke-width="1.1"/>');
  const CHEV_D = svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.1"/>');
  const XSVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M.8.8l8.4 8.4M9.2.8L.8 9.2" stroke="currentColor" stroke-width="1"/></svg>';
  const CHECK = '<svg width="12" height="12" viewBox="0 0 12 12" style="display:inline-block;vertical-align:-2px" aria-hidden="true"><path d="M2.4 6.3l2.4 2.4 4.9-5.2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
  const UP3 = '<svg viewBox="0 0 8 5" aria-hidden="true"><path d="M4 .6l3.4 3.8H.6z" fill="#333"/></svg>';
  const DN3 = '<svg viewBox="0 0 8 5" aria-hidden="true"><path d="M4 4.4L7.4.6H.6z" fill="#333"/></svg>';
  const ARROW = {
    top: svg('<path d="M3 3.2h10" stroke="#1a5fb4" stroke-width="1.6"/><path d="M8 5.2l4.6 5.6H3.4z" fill="#1a5fb4"/>'),
    up: svg('<path d="M8 4l5 6.4H3z" fill="#1a5fb4"/>'),
    down: svg('<path d="M8 12l5-6.4H3z" fill="#1a5fb4"/>'),
    bottom: svg('<path d="M3 12.8h10" stroke="#1a5fb4" stroke-width="1.6"/><path d="M8 10.8l4.6-5.6H3.4z" fill="#1a5fb4"/>'),
  };
  const TI = { // toolbar
    back: svg('<path d="M13.2 8H3.6M7.4 4.1L3.5 8l3.9 3.9" stroke="#2364aa" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    fwd: svg('<path d="M2.8 8h9.6M8.6 4.1L12.5 8l-3.9 3.9" stroke="#2364aa" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    up: svg(FOLDER + '<path d="M11.4 13V6.6M8.8 9l2.6-2.6L14 9" stroke="#1f7a33" stroke-width="1.5" fill="none"/>'),
    tree: svg('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#56636f"/><rect x="1.5" y="2.5" width="13" height="2.2" fill="#4f86cf"/><rect x="2.6" y="5.6" width="3.8" height="7" fill="#cfe2f7"/><path d="M3.3 7h2.4M3.3 8.6h2.4M3.3 10.2h2.4" stroke="#4f86cf" stroke-width=".7"/>'),
    delete: svg('<path d="M4 4l8 8M12 4l-8 8" stroke="#d13438" stroke-width="2.3" stroke-linecap="round"/>'),
    props: svg('<rect x="3" y="1.5" width="10" height="13" fill="#fff" stroke="#56636f"/><path d="M5 4.5h6M5 7h6M5 9.5h6M5 12h3.5" stroke="#4f86cf"/>'),
    refresh: svg('<path d="M13 8.2a5 5 0 1 1-1.6-3.8" stroke="#1f7a33" stroke-width="1.6" fill="none"/><path d="M12.8 1.6v3.6H9.2" fill="none" stroke="#1f7a33" stroke-width="1.6"/>'),
    export: svg('<rect x="2" y="1.5" width="9" height="13" fill="#fff" stroke="#56636f"/><path d="M4 4.5h5M4 7h5M4 9.5h2.5" stroke="#97a3ae"/><path d="M7.5 11.3h6.6M12 8.9l2.4 2.4-2.4 2.4" stroke="#1f7a33" stroke-width="1.4" fill="none"/>'),
    help: svg('<rect x="2.5" y="1.5" width="11" height="13" rx="1" fill="#2f6fbf"/><path d="M6 6.2a2 2 0 1 1 2.7 1.9c-.5.2-.7.5-.7 1v.6" stroke="#fff" stroke-width="1.3" fill="none"/><circle cx="8" cy="11.7" r=".85" fill="#fff"/>'),
    filter: svg('<path d="M1.5 2.5h13l-5 6v4.8l-3 1.7V8.5z" fill="#fff" stroke="#56636f" stroke-linejoin="round"/><path d="M3.5 3.5h9" stroke="#4f86cf"/>'),
  };
  const MBI = { // message box icons
    err: svg('<circle cx="16" cy="16" r="14" fill="#d13438"/><path d="M11 11l10 10M21 11L11 21" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>', 32),
    warn: svg('<path d="M16 3.5L29.5 27.5h-27z" fill="#ffc83d" stroke="#b38600" stroke-linejoin="round"/><path d="M16 11.5v8.5" stroke="#1b1b1b" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="23.6" r="1.6" fill="#1b1b1b"/>', 32),
    info: svg('<circle cx="16" cy="16" r="14" fill="#0067c0"/><circle cx="16" cy="9.6" r="1.9" fill="#fff"/><path d="M16 14v10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>', 32),
    ques: svg('<circle cx="16" cy="16" r="14" fill="#0067c0"/><path d="M12 12.5a4 4 0 1 1 5.6 3.7c-1 .5-1.6 1.2-1.6 2.3v1" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="16" cy="24" r="1.7" fill="#fff"/>', 32),
  };
  const APP_GPMC = '<svg viewBox="0 0 32 32"><rect x="6.5" y="4" width="19" height="23" fill="#fff" stroke="#5b6b7b"/><path d="M10 10h12M10 13.5h12M10 17h7" stroke="#3b7dd8" stroke-width="1.6"/><rect x="4.5" y="2" width="23" height="5" rx="2.5" fill="#dfe6ee" stroke="#5b6b7b"/><rect x="3.5" y="24.5" width="23" height="5" rx="2.5" fill="#dfe6ee" stroke="#5b6b7b"/><g transform="translate(16 15) scale(.95)"><path d="M8 5v3M4.5 8h7M4.5 8v2M11.5 8v2" stroke="#3d4b58" stroke-width="1" fill="none"/><rect x="5.1" y="1" width="5.8" height="4.1" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".8"/><rect x="1.1" y="10" width="6.7" height="4.7" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".8"/><rect x="8.2" y="10" width="6.7" height="4.7" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".8"/></g></svg>';
  const APP_GPME = '<svg viewBox="0 0 32 32"><rect x="6.5" y="4" width="19" height="23" fill="#fff" stroke="#5b6b7b"/><path d="M10 10h12M10 13.5h12M10 17h7" stroke="#3b7dd8" stroke-width="1.6"/><rect x="4.5" y="2" width="23" height="5" rx="2.5" fill="#dfe6ee" stroke="#5b6b7b"/><rect x="3.5" y="24.5" width="23" height="5" rx="2.5" fill="#dfe6ee" stroke="#5b6b7b"/><path d="M17.5 27.5l1-4.2L27.6 14.2l3.2 3.2-9.1 9.1z" fill="#f2c94c" stroke="#8a6a14" stroke-linejoin="round"/><path d="M17.5 27.5l1-4.2 3.2 3.2z" fill="#3d3d3d"/></svg>';

  // ---------- settings: how values read in the lists, the dialogs and the report ----------
  const PROMPT = {
    PasswordHistorySize: 'Keep password history for:', MaximumPasswordAge: 'Password will expire in:', MinimumPasswordAge: 'Password can be changed after:',
    MinimumPasswordLength: 'Password must be at least:', LockoutDuration: 'Account is locked out for:', LockoutBadCount: 'Account will lock out after:',
    ResetLockoutCount: 'Reset account lockout counter after:', InactivityLimit: 'Machine will be locked after',
  };
  const DEFAULT = { PasswordHistorySize: 24, MaximumPasswordAge: 42, MinimumPasswordAge: 1, MinimumPasswordLength: 7, LockoutDuration: 30, LockoutBadCount: 0, ResetLockoutCount: 30, InactivityLimit: 900, PasswordComplexity: true };
  const SUPPORTED = {
    NoAutorun: 'At least Windows 2000', DisableCMD: 'At least Windows 2000', DisableTaskMgr: 'At least Windows 2000',
    ForceScreenSaver: 'At least Windows 2000 Service Pack 1', ScreenSaverIsSecure: 'At least Windows 2000 Service Pack 1', ScreenSaveTimeOut: 'At least Windows 2000 Service Pack 1',
    NoLockScreenCamera: 'At least Windows Server 2012 R2, Windows 8.1 or Windows RT 8.1',
  };
  const supported = def => SUPPORTED[def.key] || 'At least Windows Vista';
  function fmtSec(def, v) {
    if (v === undefined || v === null) return 'Not Defined';
    if (def.vtype === 'bool') return v ? 'Enabled' : 'Disabled';
    if (def.vtype === 'text') return String(v);
    return `${v} ${def.unit || ''}`.trim();
  }
  const admState = v => v ? v.state : 'Not configured';
  const optVal = (o, v) => v && v.opts && v.opts[o.k] != null ? v.opts[o.k] : o.def;
  const userVer = x => Object.keys(x.settings).filter(k => { const g = window.SEC.gpDef(k); return g && g.path[0] === UC; }).length;
  const compVer = x => Math.max(0, (x.ver || 0) - userVer(x));
  function groupBy(list, f) { const m = new Map(); for (const x of list) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }

  // ---------- small HTML builders shared by both consoles ----------
  const menubarHTML = list => list.map(([k, l]) => `<button class="mb" data-mb="${k}" role="menuitem">${l}</button>`).join('');
  const toolbarHTML = list => list.map(t => t === '|' ? '<span class="tsep"></span>' : `<button class="tbtn" data-t="${t[0]}" title="${esc(t[1])}" aria-label="${esc(t[1])}">${TI[t[0]]}</button>`).join('');
  const nameCell = (icon, name) => `<span class="nm"><i class="ic">${icon}</i><span>${esc(name)}</span></span>`;
  const tb = (id, val, attrs) => `<input class="xt" id="${id}" value="${esc(val)}" ${attrs || ''} autocomplete="off" spellcheck="false">`;
  const ck = (id, label, on, attrs) => `<label class="xc"><input type="checkbox" id="${id}"${on ? ' checked' : ''} ${attrs || ''}><span>${esc(label)}</span></label>`;
  const rb = (name, id, label, on, attrs) => `<label class="xc"><input type="radio" name="${name}" id="${id}"${on ? ' checked' : ''} ${attrs || ''}><span>${esc(label)}</span></label>`;
  const lbl = t => `<span class="xl">${esc(t)}</span>`;
  const spinHTML = (id, val, min, max, dis) => `<span class="gpm-spin"><input class="xt" id="${id}" value="${esc(val)}" inputmode="numeric" maxlength="${String(max).length}" autocomplete="off" spellcheck="false" data-min="${min}" data-max="${max}"${dis ? ' disabled' : ''}><span class="gpm-spb"><button tabindex="-1" data-sp="1" aria-label="Up"${dis ? ' disabled' : ''}>${UP3}</button><button tabindex="-1" data-sp="-1" aria-label="Down"${dis ? ' disabled' : ''}>${DN3}</button></span></span>`;
  function wireSpins(el, onChange) {
    const bump = (inp, by) => { const v = parseInt(inp.value, 10); inp.value = clamp((isNaN(v) ? +inp.dataset.min : v) + by, +inp.dataset.min, +inp.dataset.max); if (onChange) onChange(); };
    el.addEventListener('click', e => { const b = e.target.closest('[data-sp]'); if (!b || b.disabled) return; e.preventDefault(); bump(b.closest('.gpm-spin').querySelector('input'), +b.dataset.sp); });
    el.addEventListener('keydown', e => { const inp = e.target.closest && e.target.closest('.gpm-spin input'); if (inp && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); bump(inp, e.key === 'ArrowUp' ? 1 : -1); } });
    el.addEventListener('input', e => { const inp = e.target.closest && e.target.closest('.gpm-spin input'); if (inp && /\D/.test(inp.value)) inp.value = inp.value.replace(/\D/g, ''); });
  }
  // A details-pane list view (reuses the .mmc-lv look). cols: [[title, width]], rows: [{ key, cells: [html] }]
  // A negative width makes that column take the spare room (at least |width| px) instead of a filler column,
  // so the narrower columns after it stay in view in a small window.
  function lvHTML(cls, cols, rows, sel, empty) {
    const flex = cols.some(c => c[1] < 0), fill = flex ? '' : '<th class="fill"></th>', fillTd = flex ? '' : '<td class="fill"></td>';
    const wsum = cols.reduce((a, c) => a + Math.abs(c[1]), 0) + (flex ? 0 : 20);
    return `<div class="mmc-lv gpm-lv${cls ? ' ' + cls : ''}" tabindex="0" role="grid"><table style="min-width:${wsum}px"><thead><tr>${cols.map(([t, wd]) => `<th${wd < 0 ? '' : ` style="width:${wd}px"`}><span class="th">${esc(t)}</span></th>`).join('')}${fill}</tr></thead><tbody>${rows.map(r => `<tr data-k="${enc(r.key)}" class="${r.key === sel ? 'sel' : ''}" role="row">${r.cells.map(c => `<td>${c}</td>`).join('')}${fillTd}</tr>`).join('')}</tbody></table>${rows.length || empty === false ? '' : `<p class="empty">${esc(empty || 'There are no items to show in this view.')}</p>`}</div>`;
  }
  const rowEl = (lv, k) => [...lv.querySelectorAll('tbody tr')].find(r => dec(r.dataset.k) === k) || null;
  // click / double-click / right-click / keyboard for every .gpm-lv inside `box`
  function wireLV(box, o) {
    const keys = lv => [...lv.querySelectorAll('tbody tr')].map(r => dec(r.dataset.k));
    box.addEventListener('click', e => { const lv = e.target.closest('.gpm-lv'); if (!lv || e.target.closest('thead')) return; const tr = e.target.closest('tbody tr'); o.select(tr ? dec(tr.dataset.k) : null); });
    box.addEventListener('dblclick', e => { const tr = e.target.closest('.gpm-lv tbody tr'); if (tr) o.open(dec(tr.dataset.k)); });
    box.addEventListener('contextmenu', e => {
      const lv = e.target.closest('.gpm-lv'); if (!lv) return;
      e.preventDefault(); if (e.target.closest('thead')) return;
      lv.focus({ preventScroll: true });
      const tr = e.target.closest('tbody tr'), k = tr ? dec(tr.dataset.k) : null;
      o.select(k); o.menu(k, e.clientX, e.clientY);
    });
    box.addEventListener('keydown', e => {
      const lv = e.target.closest && e.target.closest('.gpm-lv'); if (!lv || e.target !== lv) return;
      const ks = keys(lv), i = ks.indexOf(o.sel());
      const mv = n => { if (!ks.length) return; n = clamp(n, 0, ks.length - 1); o.select(ks[n]); const tr = rowEl(lv, ks[n]); if (tr) tr.scrollIntoView({ block: 'nearest' }); };
      const page = Math.max(1, Math.floor(lv.clientHeight / 22) - 2);
      switch (e.key) {
        case 'ArrowDown': e.preventDefault(); mv(i < 0 ? 0 : i + 1); break;
        case 'ArrowUp': e.preventDefault(); mv(i < 0 ? 0 : i - 1); break;
        case 'PageDown': e.preventDefault(); mv(i + page); break;
        case 'PageUp': e.preventDefault(); mv(i - page); break;
        case 'Home': e.preventDefault(); mv(0); break;
        case 'End': e.preventDefault(); mv(ks.length - 1); break;
        case 'Enter': e.preventDefault(); if (i > -1) o.open(ks[i]); break;
        case 'Delete': e.preventDefault(); if (i > -1 && o.del) o.del(ks[i]); break;
        case 'F2': e.preventDefault(); if (i > -1 && o.rename) o.rename(ks[i]); break;
        case 'F10': if (!e.shiftKey) break; // fall through
        case 'ContextMenu': { e.preventDefault(); const tr = i > -1 ? rowEl(lv, ks[i]) : null, r = (tr || lv).getBoundingClientRect(); o.menu(i > -1 ? ks[i] : null, r.left + 40, tr ? r.bottom : r.top + 30); break; }
      }
    });
  }
  function treeHTML(rootKey, kidsOf, nodeOf, isOpen, cur) {
    let h = '';
    const walk = (k, d) => {
      const n = nodeOf(k); if (!n) return;
      const ks = kidsOf(k), op = isOpen(k), sel = k === cur;
      h += `<div class="tn${sel ? ' sel' : ''}" role="treeitem" aria-level="${d + 1}" aria-selected="${sel}"${ks.length ? ` aria-expanded="${op}"` : ''} data-k="${enc(k)}" style="--d:${d}"><span class="tw" data-tw="1">${ks.length ? (op ? CHEV_D : CHEV_R) : ''}</span><i class="ic">${n.icon}</i><span class="tl">${esc(n.name)}</span></div>`;
      if (op) ks.forEach(x => walk(x, d + 1));
    };
    walk(rootKey, 0);
    return h;
  }
  function wireTree(treeEl, o) { // o: { cur, go, toggle, kidsOf, isOpen, parent, menu, del, rename, open, focus }
    treeEl.addEventListener('focusin', () => o.focus && o.focus());
    treeEl.addEventListener('click', e => { const tn = e.target.closest('.tn'); if (!tn) return; const k = dec(tn.dataset.k); if (e.target.closest('[data-tw]') && o.kidsOf(k).length) { o.toggle(k); return; } o.go(k); });
    treeEl.addEventListener('dblclick', e => { const tn = e.target.closest('.tn'); if (!tn || e.target.closest('[data-tw]')) return; const k = dec(tn.dataset.k); if (o.kidsOf(k).length) o.toggle(k); else if (o.open) o.open(k); });
    treeEl.addEventListener('contextmenu', e => {
      e.preventDefault();
      const tn = e.target.closest('.tn'); if (!tn) return;
      treeEl.focus({ preventScroll: true }); tn.classList.add('ctx');
      o.menu(dec(tn.dataset.k), e.clientX, e.clientY);
    });
    treeEl.addEventListener('keydown', e => {
      if (e.target !== treeEl) return;
      const nodes = [...treeEl.querySelectorAll('.tn')].map(n => dec(n.dataset.k)), cur = o.cur(), i = nodes.indexOf(cur), kids = o.kidsOf(cur);
      switch (e.key) {
        case 'ArrowDown': e.preventDefault(); if (i < nodes.length - 1) o.go(nodes[i + 1]); break;
        case 'ArrowUp': e.preventDefault(); if (i > 0) o.go(nodes[i - 1]); break;
        case 'ArrowRight': e.preventDefault(); if (kids.length) { if (!o.isOpen(cur)) o.toggle(cur); else o.go(kids[0]); } break;
        case 'ArrowLeft': e.preventDefault(); if (kids.length && o.isOpen(cur)) o.toggle(cur); else { const p = o.parent(cur); if (p) o.go(p); } break;
        case 'Home': e.preventDefault(); if (nodes.length) o.go(nodes[0]); break;
        case 'End': e.preventDefault(); if (nodes.length) o.go(nodes[nodes.length - 1]); break;
        case 'Enter': e.preventDefault(); if (kids.length) o.toggle(cur); else if (o.open) o.open(cur); break;
        case 'Delete': e.preventDefault(); if (o.del) o.del(cur); return;
        case 'F2': e.preventDefault(); if (o.rename) o.rename(cur); return;
        case 'F10': if (!e.shiftKey) return; // fall through
        case 'ContextMenu': { e.preventDefault(); const tn = treeEl.querySelector('.tn.sel'); if (!tn) return; const r = tn.getBoundingClientRect(); tn.classList.add('ctx'); o.menu(cur, r.left + 30, r.bottom); return; }
        default: return;
      }
      const sel = treeEl.querySelector('.tn.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
    });
  }
  function wireSplit(root, mmc, treeEl, get, set) {
    root.querySelector('.mmc-split').addEventListener('pointerdown', e => {
      e.preventDefault();
      const sp = e.currentTarget; sp.setPointerCapture(e.pointerId);
      const sx = e.clientX, ow = get(), max = Math.max(160, mmc.clientWidth - 160);
      const mv = ev => { const v = clamp(ow + ev.clientX - sx, 100, max); set(v); treeEl.style.width = v + 'px'; };
      const up = () => { sp.removeEventListener('pointermove', mv); sp.removeEventListener('pointerup', up); sp.removeEventListener('pointercancel', up); };
      sp.addEventListener('pointermove', mv); sp.addEventListener('pointerup', up); sp.addEventListener('pointercancel', up);
    });
  }
  // Inline rename: the label turns into an edit box (Enter keeps it, Esc cancels).
  function inlineEdit(span, value, done) {
    const inp = document.createElement('input');
    inp.className = 'gpm-ren'; inp.value = value; inp.spellcheck = false; inp.setAttribute('aria-label', 'New name');
    span.replaceWith(inp); inp.focus(); inp.select();
    let fin = false;
    const outside = e => { if (e.target !== inp) finish(true); };
    const finish = ok => { if (fin) return; fin = true; document.removeEventListener('pointerdown', outside, true); done(ok ? inp.value.trim() : null); };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
    inp.addEventListener('blur', () => finish(true));
    ['click', 'dblclick', 'contextmenu'].forEach(t => inp.addEventListener(t, e => e.stopPropagation()));
    document.addEventListener('pointerdown', outside, true);
  }

  // ---------- menus and Win32 dialog boxes (same look and behavior as aduc.js) ----------
  function makeKit(o) { // o: { root, ctx, title, barKeys, barItems(key), focusBack() }
    const root = o.root, ctx = o.ctx;
    const mmcEl = () => root.querySelector('.mmc');
    const menus = document.createElement('div'); menus.className = 'xmenus'; document.body.appendChild(menus); // like real menus, they float above every window
    let MS = null;
    function closeMenus() { menus.innerHTML = ''; MS = null; root.querySelectorAll('.mb.on, .tn.ctx').forEach(b => b.classList.remove('on', 'ctx')); }
    function panel(list, x, y, level) {
      const el = document.createElement('div');
      el.className = 'xm'; el.setAttribute('role', 'menu'); el.tabIndex = -1;
      el.innerHTML = list.map((it, i) => {
        if (it.sep) return '<div class="xms" role="separator"></div>';
        const role = it.check !== undefined ? 'menuitemcheckbox' : it.radio !== undefined ? 'menuitemradio' : 'menuitem';
        const ar = role === 'menuitem' ? '' : ` aria-checked="${!!(it.check || it.radio)}"`;
        return `<button class="xmi" role="${role}"${ar} data-i="${i}"${it.dis ? ' disabled aria-disabled="true"' : ''}><span class="xck">${it.check ? CHECK : it.radio ? '&#9679;' : ''}</span><span class="xml">${esc(it.label)}</span><span class="xma">${it.sub ? CHEV_R : ''}</span></button>`;
      }).join('');
      el._list = list; el._level = level;
      menus.appendChild(el);
      el.style.left = clamp(x, 2, innerWidth - el.offsetWidth - 2) + 'px';
      el.style.top = clamp(y, 2, innerHeight - el.offsetHeight - 2) + 'px';
      return el;
    }
    function openMenu(list, x, y, bar) {
      closeMenus();
      if (!list || !list.length) return;
      MS = { levels: [], bar: bar || null };
      const p = panel(list, x, y, 0); MS.levels.push(p);
      if (bar) { const b = root.querySelector(`.mb[data-mb="${bar}"]`); if (b) b.classList.add('on'); }
      p.focus();
    }
    function closeLevels(n) { while (MS && MS.levels.length > n) MS.levels.pop().remove(); }
    function openSub(btn) {
      const pn = btn.closest('.xm'), lvl = pn._level, it = pn._list[+btn.dataset.i];
      closeLevels(lvl + 1);
      if (!it || !it.sub || btn.disabled) return null;
      const b = btn.getBoundingClientRect();
      const p = panel(it.sub, b.right - 3, b.top - 4, lvl + 1);
      if (b.right + p.offsetWidth > innerWidth) p.style.left = Math.max(2, b.left - p.offsetWidth + 3) + 'px';
      p._from = btn; MS.levels.push(p);
      return p;
    }
    function pick(btn) {
      const it = btn.closest('.xm')._list[+btn.dataset.i];
      if (!it || btn.disabled) return;
      if (it.sub) { const p = openSub(btn); if (p) { const f = p.querySelector('.xmi:not([disabled])'); if (f) f.focus(); } return; }
      closeMenus();
      if (it.fn) it.fn();
    }
    function openBar(key) {
      const b = root.querySelector(`.mb[data-mb="${key}"]`); if (!b) return;
      const br = b.getBoundingClientRect();
      openMenu(o.barItems(key), br.left, br.bottom, key);
    }
    menus.addEventListener('mouseover', e => {
      const b = e.target.closest('.xmi'); if (!b || !MS) return;
      b.focus();
      const pn = b.closest('.xm'), it = pn._list[+b.dataset.i];
      if (it && it.sub && !b.disabled) { if (!MS.levels[pn._level + 1] || MS.levels[pn._level + 1]._from !== b) openSub(b); }
      else closeLevels(pn._level + 1);
    });
    menus.addEventListener('click', e => { const b = e.target.closest('.xmi'); if (b) pick(b); });
    menus.addEventListener('contextmenu', e => e.preventDefault());
    menus.addEventListener('keydown', e => {
      if (!MS) return;
      const pn = e.target.closest('.xm') || MS.levels[MS.levels.length - 1];
      const btns = [...pn.querySelectorAll('.xmi:not([disabled])')], i = btns.indexOf(document.activeElement), k = e.key, keys = o.barKeys;
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); const n = btns[(i + (k === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length] || btns[0]; if (n) n.focus(); }
      else if (k === 'ArrowRight') { e.preventDefault(); const b = btns[i], it = b && pn._list[+b.dataset.i]; if (it && it.sub) pick(b); else if (MS.bar) { openBar(keys[(keys.indexOf(MS.bar) + 1) % keys.length]); focusFirst(); } }
      else if (k === 'ArrowLeft') { e.preventDefault(); if (pn._level > 0) { const from = pn._from; closeLevels(pn._level); if (from) from.focus(); } else if (MS.bar) { openBar(keys[(keys.indexOf(MS.bar) + keys.length - 1) % keys.length]); focusFirst(); } }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); if (pn._level > 0) { const from = pn._from; closeLevels(pn._level); if (from) from.focus(); } else { closeMenus(); o.focusBack(); } }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (btns[i]) pick(btns[i]); }
      else if (k === 'Tab') e.preventDefault();
    });
    function focusFirst() { const p = MS && MS.levels[0]; const f = p && p.querySelector('.xmi:not([disabled])'); if (f) f.focus(); }
    document.addEventListener('pointerdown', e => { if (MS && !menus.contains(e.target) && !(root.contains(e.target) && e.target.closest('.mb'))) closeMenus(); }, true);
    addEventListener('resize', closeMenus);
    addEventListener('blur', closeMenus);
    const bar = root.querySelector('.mmc-menubar');
    bar.addEventListener('click', e => { const b = e.target.closest('.mb'); if (!b) return; if (MS && MS.bar === b.dataset.mb) closeMenus(); else openBar(b.dataset.mb); });
    bar.addEventListener('mouseover', e => { const b = e.target.closest('.mb'); if (b && MS && MS.bar && MS.bar !== b.dataset.mb) openBar(b.dataset.mb); });
    mmcEl().addEventListener('keydown', e => {
      if (e.altKey && !e.ctrlKey && e.key.length === 1) {
        const k = o.barKeys.find(x => x[0] === e.key.toLowerCase());
        if (k) { e.preventDefault(); openBar(k); focusFirst(); }
      }
    });

    // dialog boxes
    const DLGS = [];
    let zTop = 1;
    function dialog(d0) { // { title, body, buttons: [[key, label, {def, dis, left}]], onButton(key, d) (false keeps it open), owner, modal, width, cls, help, onOpen, onClose }
      const el = document.createElement('div');
      el.className = 'xd' + (d0.cls ? ' ' + d0.cls : '');
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', d0.title);
      const btns = d0.buttons === undefined ? [['ok', 'OK', { def: true }], ['cancel', 'Cancel']] : d0.buttons;
      el.innerHTML = `<div class="xd-t"><span class="xd-tt">${esc(d0.title)}</span>${d0.help ? '<button class="xd-tb xd-q" data-b="_help" aria-label="Help" title="Help">?</button>' : ''}<button class="xd-tb xd-x" data-b="${btns && btns.some(b => b[0] === 'cancel') ? 'cancel' : '_x'}" aria-label="Close" title="Close">${XSVG}</button></div>
        <div class="xd-b">${d0.body}</div>${btns && btns.length ? `<div class="xd-f">${btns.map(([k, l, f]) => `<button class="xb${f && f.def ? ' def' : ''}${f && f.left ? ' left' : ''}" data-b="${k}"${f && f.dis ? ' disabled' : ''}>${esc(l)}</button>`).join('')}</div>` : ''}`;
      if (d0.width) el.style.width = typeof d0.width === 'number' ? d0.width + 'px' : d0.width;
      const d = { el, o: d0, owner: d0.owner || null, close: () => closeDlg(d), q: s => el.querySelector(s), v: id => el.querySelector('#' + id) };
      if (ctx.popup) ctx.popup(el); else { mmcEl().appendChild(el); el.style.zIndex = ++zTop; }
      position(d);
      if (d0.modal !== false) block(d);
      DLGS.push(d);
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-b]'); if (!b || b.disabled) return;
        e.preventDefault();
        const k = b.dataset.b;
        if (k === '_help') { if (ctx.help) ctx.help('gpo'); return; }
        if (k === '_x') { closeDlg(d); return; }
        const r = d0.onButton ? d0.onButton(k, d) : undefined;
        if (r === false) return;
        if (['ok', 'cancel', 'yes', 'no', 'close'].includes(k) || r === true) closeDlg(d);
      });
      el.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); const c = el.querySelector('.xd-f [data-b=cancel], .xd-f [data-b=close], .xd-f [data-b=no]'); if (c) c.click(); else closeDlg(d); return; }
        if (e.key === 'Enter') {
          const t = e.target;
          if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.closest('.xlist')) return;
          const def = el.querySelector('.xd-f .xb.def:not([disabled])');
          if (def) { e.preventDefault(); def.click(); }
        }
      });
      if (!ctx.popup) el.addEventListener('pointerdown', () => { el.style.zIndex = ++zTop; });
      drag(d);
      // focus at once (so typing straight after the dialog opens lands in it), and again a tick later if something took it away
      const first = () => { if (d.closed || el.contains(document.activeElement)) return; const f = el.querySelector('[autofocus]') || el.querySelector('.xd-b input:not([disabled]):not([readonly]):not([type=radio]):not([type=checkbox]), .xd-f .xb.def'); if (f) { f.focus(); if (f.select && f.matches('[data-sel]')) f.select(); } };
      if (d0.onOpen) d0.onOpen(d);
      first(); setTimeout(first, 20);
      return d;
    }
    function position(d) {
      const par = d.el.parentElement; if (!par) return;
      const pr = par.getBoundingClientRect(), or = (d.owner ? d.owner.el : mmcEl()).getBoundingClientRect();
      const ww = d.el.offsetWidth, hh = d.el.offsetHeight;
      let x = or.left - pr.left + (or.width - ww) / 2, y = or.top - pr.top + Math.max(10, (or.height - hh) / 2.4);
      if (d.o.modal === false) { const n = DLGS.filter(x2 => x2.o.modal === false && !x2.closed).length; x += n * 22; y += n * 22; }
      d.el.style.left = Math.round(clamp(x, 4, Math.max(4, pr.width - ww - 4))) + 'px';
      d.el.style.top = Math.round(clamp(y, 4, Math.max(4, pr.height - hh - 4))) + 'px';
    }
    function drag(d) {
      const t = d.el.querySelector('.xd-t');
      t.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('.xd-tb')) return;
        e.preventDefault(); t.setPointerCapture(e.pointerId);
        const pr = d.el.parentElement.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = d.el.offsetLeft, oy = d.el.offsetTop;
        const mv = ev => { d.el.style.left = clamp(ox + ev.clientX - sx, -d.el.offsetWidth + 80, pr.width - 60) + 'px'; d.el.style.top = clamp(oy + ev.clientY - sy, 0, pr.height - 28) + 'px'; };
        const up = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up); };
        t.addEventListener('pointermove', mv); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
      });
    }
    function block(d) { // a modal box blocks its owner (the console, or the dialog that opened it) until it closes
      const tgt = d.owner ? d.owner.el : mmcEl();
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
    function raise(d) { if (ctx.popup) d.el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); else d.el.style.zIndex = ++zTop; flash(d); }
    function closeDlg(d) {
      if (d.closed) return; d.closed = true;
      DLGS.filter(x => x.owner === d).forEach(closeDlg);
      if (d.shield) { d.shield._by = d.shield._by.filter(x => x !== d); if (!d.shield._by.length) d.shield.remove(); }
      d.el.remove(); DLGS.splice(DLGS.indexOf(d), 1);
      if (d.o.onClose) d.o.onClose(d);
      const next = d.owner && !d.owner.closed ? d.owner.el.querySelector('.xd-f .xb.def') : null;
      if (next) next.focus(); else if (!d.owner && !DLGS.some(x => x.o.modal !== false)) o.focusBack();
    }
    function closeAll() { DLGS.slice().reverse().forEach(closeDlg); closeMenus(); }
    function msg(text, opt) {
      opt = opt || {};
      const ps = String(text).split('\n').map(p => p.trim() ? `<p>${esc(p)}</p>` : '').join('');
      return dialog({
        title: opt.title || o.title, cls: 'xmsg', owner: opt.owner, width: 'auto',
        body: `<div class="xmsg-m"><i class="xmsg-i">${MBI[opt.icon || 'info']}</i><div class="xmsg-tx">${ps}${opt.extra || ''}</div></div>`,
        buttons: opt.buttons || [['ok', 'OK', { def: true }]], onButton: opt.onButton, onClose: opt.onClose,
      });
    }
    const errorBox = (text, owner) => msg(text, { icon: 'err', owner });
    function attempt(fn, owner) {
      try { fn(); return true; } catch (e) {
        if (!e || e.constructor !== Error) console.error(e);
        errorBox(e && e.message ? e.message : String(e), owner); return false;
      }
    }
    // Win32 tab control inside dialogs
    function tabsHTML(rows) { return `<div class="xtabs" data-rows="${rows.length}">${rows.map((r, i) => `<div class="xtr" data-r="${i}">${r.map(t => `<button class="xtab" data-tab="${esc(t)}" role="tab">${esc(t)}</button>`).join('')}</div>`).join('')}</div>`; }
    function tabs(d, rows, first) {
      const strip = d.q('.xtabs');
      const show = name => {
        strip.querySelectorAll('.xtab').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        d.el.querySelectorAll('.xpg').forEach(p => { p.hidden = p.dataset.pg !== name; });
        d.tab = name;
      };
      strip.addEventListener('click', e => { const b = e.target.closest('.xtab'); if (b) { show(b.dataset.tab); b.focus(); } });
      strip.addEventListener('keydown', e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const all = rows.flat(), i = all.indexOf(d.tab), n = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
        show(n); const b = [...strip.querySelectorAll('.xtab')].find(x => x.dataset.tab === n); if (b) b.focus(); e.preventDefault();
      });
      show(first || rows[0][0]);
    }
    // plain Win32 list views inside dialogs
    function listView(cls, cols, rows, opt) {
      opt = opt || {};
      return `<div class="xlist ${cls}" tabindex="0"><table><thead><tr>${cols.map(([t, wd]) => `<th style="width:${wd}px">${esc(t)}</th>`).join('')}<th class="fill"></th></tr></thead><tbody>${rows.map(r => `<tr data-k="${enc(r.key)}">${r.cells.map(c => `<td>${c}</td>`).join('')}<td class="fill"></td></tr>`).join('')}</tbody></table>${rows.length || !opt.empty ? '' : `<p class="empty">${esc(opt.empty)}</p>`}</div>`;
    }
    function wireList(d, sel, onOpen) {
      const box = d.q(sel); if (!box) return;
      const rowsOf = () => [...box.querySelectorAll('tbody tr')];
      box.addEventListener('click', e => { const r = e.target.closest('tbody tr'); rowsOf().forEach(x => x.classList.toggle('sel', x === r)); });
      box.addEventListener('dblclick', e => { const r = e.target.closest('tbody tr'); if (r && onOpen) onOpen(dec(r.dataset.k)); });
      box.addEventListener('keydown', e => {
        const all = rowsOf(); if (!all.length) return;
        const cur = all.findIndex(x => x.classList.contains('sel'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = clamp(cur + (e.key === 'ArrowDown' ? 1 : -1), 0, all.length - 1); all.forEach((x, i) => x.classList.toggle('sel', i === n)); all[n].scrollIntoView({ block: 'nearest' }); }
        else if (e.key === 'Enter' && cur > -1 && onOpen) { e.preventDefault(); e.stopPropagation(); onOpen(dec(all[cur].dataset.k)); }
      });
    }
    const selKeys = (d, sel) => [...d.el.querySelectorAll(sel + ' tbody tr.sel')].map(r => dec(r.dataset.k));
    return { openMenu, closeMenus, dialog, msg, errorBox, attempt, closeAll, raise, find: f => DLGS.find(f), busy: () => DLGS.length > 0, tabsHTML, tabs, listView, wireList, selKeys };
  }

  // =====================================================================================
  // Group Policy Management (gpmc.msc)
  // =====================================================================================
  function mountGPMC(root, ctx) {
    const A = window.AD, X = window.SEC;
    const w = () => ctx.world();
    const ROOT = A.ROOT, DOM = A.DOMAIN;
    const ckey = dn => 'c:' + nk(dn), lkey = l => 'l:' + l.gpo + '@' + nk(l.dn);
    const S = {
      at: '#root', open: new Set(['#root', '#forest', '#domains', ckey(ROOT)]), tab: { cont: 'Linked Group Policy Objects', gpo: 'Scope', folder: 'Contents' },
      lsel: null, back: [], fwd: [], tree: true, treeW: 270, pane: 'tree', repHide: new Set(), starter: false, detected: 0, last: '',
    };
    root.innerHTML = `<div class="mmc gpm gpm-c" tabindex="-1">
      <div class="mmc-menubar" role="menubar">${menubarHTML([['file', 'File'], ['action', 'Action'], ['view', 'View'], ['window', 'Window'], ['help', 'Help']])}</div>
      <div class="mmc-tools" role="toolbar">${toolbarHTML([['back', 'Back'], ['fwd', 'Forward'], '|', ['up', 'Up one level'], ['tree', 'Show/Hide Console Tree'], '|', ['delete', 'Delete'], ['refresh', 'Refresh'], '|', ['help', 'Help']])}</div>
      <div class="mmc-main">
        <div class="mmc-tree" tabindex="0" role="tree" aria-label="Console tree"></div>
        <div class="mmc-split" aria-hidden="true"></div>
        <div class="mmc-res"><div class="gpm-hd"></div><div class="gpm-tabs" role="tablist"></div><div class="gpm-pg"></div></div>
      </div>
      <div class="mmc-status"><span></span></div>
    </div>`;
    const $ = s => root.querySelector(s);
    const mmc = $('.mmc'), treeEl = $('.mmc-tree'), hd = $('.gpm-hd'), tabsEl = $('.gpm-tabs'), pg = $('.gpm-pg');
    const K = makeKit({ root, ctx, title: 'Group Policy Management', barKeys: ['file', 'action', 'view', 'window', 'help'], barItems, focusBack });
    function focusBack() { const lv = S.pane === 'list' && pg.querySelector('.gpm-lv'); (lv || treeEl).focus({ preventScroll: true }); }

    // ---------- the console tree ----------
    function contOf(k) { if (!k || !k.startsWith('c:')) return null; const key = k.slice(2); return w().containers.find(c => (c.kind === 'ou' || c.kind === 'domain') && nk(c.dn) === key) || null; }
    function linkOf(k) { if (!k || !k.startsWith('l:')) return null; const i = k.indexOf('@'), id = k.slice(2, i), dk = k.slice(i + 1); return w().gpo.links.find(l => l.gpo === id && nk(l.dn) === dk) || null; }
    function gpoOf(k) { if (!k) return null; if (k.startsWith('g:')) return X.gpo(w(), k.slice(2)); const l = linkOf(k); return l ? X.gpo(w(), l.gpo) : null; }
    const childOUs = dn => w().containers.filter(c => c.kind === 'ou' && nk(A.parentDN(c.dn)) === nk(dn)).sort(byName);
    function locName(dn) { const c = A.container(w(), dn); return !c ? dn : c.kind === 'domain' ? DOM : c.name; }
    const contIcon = c => ico(c.kind === 'domain' ? D_IN : FOLDER + OUCARD, X.isBlockedOU(w(), c.dn) ? BLOCK_OV : '');
    const linkIcon = l => ico(GPO_IN, LINK_OV + (l.enforced ? LOCK_OV : ''), !l.enabled);
    function kidsOf(k) {
      const W = w();
      if (k === '#root') return ['#forest'];
      if (k === '#forest') return ['#domains', '#sites', '#model', '#results'];
      if (k === '#domains') return [ckey(ROOT)];
      if (k === '#gpos') return W.gpo.gpos.slice().sort(byName).map(x => 'g:' + x.id);
      const c = contOf(k); if (!c) return [];
      const links = X.linksAt(W, c.dn).filter(l => X.gpo(W, l.gpo)).map(lkey);
      return links.concat(childOUs(c.dn).map(x => ckey(x.dn)), c.kind === 'domain' ? ['#gpos', '#wmi', '#starter'] : []);
    }
    function info(k) {
      const W = w();
      switch (k) {
        case '#root': return { name: 'Group Policy Management', icon: svg(GPO_IN), type: 'root' };
        case '#forest': return { name: 'Forest: ' + DOM, icon: svg(FOREST_IN), type: 'forest' };
        case '#domains': return { name: 'Domains', icon: svg(FOLDER), type: 'domains' };
        case '#sites': return { name: 'Sites', icon: svg(SITES_IN), type: 'sites' };
        case '#model': return { name: 'Group Policy Modeling', icon: svg(MODEL_IN), type: 'model' };
        case '#results': return { name: 'Group Policy Results', icon: svg(RESULTS_IN), type: 'results' };
        case '#gpos': return { name: 'Group Policy Objects', head: 'Group Policy Objects in ' + DOM, icon: svg(FOLDER), type: 'gpos' };
        case '#wmi': return { name: 'WMI Filters', head: 'WMI Filters in ' + DOM, icon: svg(FOLDER), type: 'wmi' };
        case '#starter': return { name: 'Starter GPOs', head: 'Starter GPOs in ' + DOM, icon: svg(FOLDER), type: 'starter' };
      }
      if (!k) return null;
      if (k.startsWith('c:')) { const c = contOf(k); return c ? { name: c.kind === 'domain' ? DOM : c.name, icon: contIcon(c), type: 'cont', c } : null; }
      if (k.startsWith('l:')) { const l = linkOf(k), x = l && X.gpo(W, l.gpo); return x ? { name: x.name, icon: linkIcon(l), type: 'link', l, x } : null; }
      if (k.startsWith('g:')) { const x = X.gpo(W, k.slice(2)); return x ? { name: x.name, icon: ico(GPO_IN, '', x.status === 'All settings disabled'), type: 'gpo', x } : null; }
      return null;
    }
    function parentOf(k) {
      if (!k || k === '#root') return null;
      if (k === '#forest') return '#root';
      if (['#domains', '#sites', '#model', '#results'].includes(k)) return '#forest';
      if (['#gpos', '#wmi', '#starter'].includes(k)) return ckey(ROOT);
      if (k.startsWith('g:')) return '#gpos';
      if (k.startsWith('l:')) return 'c:' + k.slice(k.indexOf('@') + 1);
      if (k.startsWith('c:')) { const c = contOf(k); return !c || c.kind === 'domain' ? '#domains' : ckey(A.parentDN(c.dn)); }
      return null;
    }
    function reveal(k) { let p = parentOf(k); while (p) { S.open.add(p); p = parentOf(p); } }
    function isBelow(k, top) { let p = parentOf(k); while (p) { if (p === top) return true; p = parentOf(p); } return false; }

    // ---------- the details pane ----------
    function tabsFor(n) {
      if (n.type === 'cont') return n.c.kind === 'domain' ? ['Status', 'Linked Group Policy Objects', 'Group Policy Inheritance', 'Delegation'] : ['Linked Group Policy Objects', 'Group Policy Inheritance', 'Delegation'];
      if (n.type === 'link' || n.type === 'gpo') return ['Scope', 'Details', 'Settings', 'Delegation', 'Status'];
      if (n.type === 'gpos' || n.type === 'wmi' || n.type === 'starter') return ['Contents', 'Delegation'];
      return ['Contents'];
    }
    const tgroup = n => n.type === 'cont' ? 'cont' : n.type === 'link' || n.type === 'gpo' ? 'gpo' : 'folder';
    function curTab(n) { const ts = tabsFor(n), t = S.tab[tgroup(n)]; return ts.includes(t) ? t : n.type === 'cont' ? 'Linked Group Policy Objects' : ts[0]; }
    // what the console shows here counts as "looking" at Group Policy (for the verify star)
    function loggable() {
      const n = info(S.at); if (!n) return false;
      const t = curTab(n);
      return (n.type === 'cont' && (t === 'Linked Group Policy Objects' || t === 'Group Policy Inheritance')) || ((n.type === 'link' || n.type === 'gpo') && t === 'Settings');
    }
    function viewed() { if (loggable()) X.read(w(), 'gpo:view', 'gui'); }
    const yn = b => b ? 'Yes' : 'No';
    // Closest first, link order 1 before 2; enforced links go on top (the highest level wins); Block Inheritance drops non-enforced links from above.
    function inheritance(dn) {
      const W = w(), parts = nk(dn).split(','), rootN = nk(ROOT).split(',').length, chain = [];
      for (let i = parts.length - rootN; i >= 0; i--) chain.push(parts.slice(i).join(','));
      let blockedFrom = -1;
      chain.forEach((c, i) => { if (X.isBlockedOU(W, c)) blockedFrom = i; });
      const enf = [], norm = [];
      chain.forEach((c, i) => {
        for (const l of X.linksAt(W, c)) {
          if (!l.enabled) continue;
          const x = X.gpo(W, l.gpo); if (!x) continue;
          if (l.enforced) enf.push({ l, x, i });
          else if (i >= blockedFrom) norm.push({ l, x, i });
        }
      });
      enf.sort((a, b) => a.i - b.i || a.l.order - b.l.order);
      norm.sort((a, b) => b.i - a.i || a.l.order - b.l.order);
      return enf.concat(norm);
    }
    function linkedHTML(c) {
      const W = w();
      const rows = X.linksAt(W, c.dn).map(l => { const x = X.gpo(W, l.gpo); return x && { key: lkey(l), cells: [String(l.order), nameCell(linkIcon(l), x.name), yn(l.enforced), yn(l.enabled), esc(ST_SHORT[x.status] || x.status), 'None', esc(fmtDate(x.modified)), esc(DOM)] }; }).filter(Boolean);
      const arr = [['top', 'Move link to top'], ['up', 'Move link up'], ['down', 'Move link down'], ['bottom', 'Move link to bottom']];
      return `<div class="gpm-lk"><div class="gpm-arr">${arr.map(([k, t]) => `<button class="gpm-ab" data-mv="${k}" title="${t}" aria-label="${t}" disabled>${ARROW[k]}</button>`).join('')}</div>${lvHTML('', [['Link Order', 72], ['GPO', 210], ['Enforced', 70], ['Link Enabled', 86], ['GPO Status', 120], ['WMI Filter', 80], ['Modified', 150], ['Domain', 100]], rows, S.lsel)}</div>`;
    }
    function inheritHTML(c) {
      const rows = inheritance(c.dn).map((r, i) => ({ key: 'i:' + lkey(r.l), cells: [String(i + 1), nameCell(linkIcon(r.l), r.x.name), esc(locName(r.l.dn)), esc(ST_SHORT[r.x.status] || r.x.status), 'None'] }));
      return `<div class="gpm-note">This list does not include any GPOs linked to sites. For more details, see Help.</div>${lvHTML('gpm-pad', [['Precedence', 80], ['GPO', 220], ['Location', 160], ['GPO Status', 130], ['WMI Filter', 90]], rows, S.lsel)}`;
    }
    const grp = name => nameCell(svg(G_IN), name);
    const btnRow = labels => `<div class="gpm-btns">${labels.map(l => l === '|' ? '<span class="gpm-sp"></span>' : `<button class="gpm-b" disabled>${esc(l)}</button>`).join('')}</div>`;
    function contDelegHTML(c) {
      const dom = c.kind === 'domain';
      const rows = (dom
        ? [['Administrators (MOCHI\\Administrators)', 'This container only', 'No'], ['Domain Admins (MOCHI\\Domain Admins)', 'This container only', 'No'], ['Enterprise Admins (MOCHI\\Enterprise Admins)', 'This container and all child containers', 'No'], ['SYSTEM', 'This container only', 'No']]
        : [['Domain Admins (MOCHI\\Domain Admins)', 'This container and all child containers', 'Yes'], ['Enterprise Admins (MOCHI\\Enterprise Admins)', 'This container and all child containers', 'Yes'], ['SYSTEM', 'This container and all child containers', 'Yes']])
        .map((r, i) => ({ key: 'd:' + i, cells: [grp(r[0]), esc(r[1]), r[2]] }));
      return `<div class="gpm-sc"><div class="gpm-row"><span>Permission:</span><select class="gpm-s" aria-label="Permission"><option>Link GPOs</option><option>Perform Group Policy Modeling analyses</option><option>Read Group Policy Results data</option></select></div>
        <p>Groups and users:</p>${lvHTML('gpm-box', [['Name', 260], ['Applies To', 230], ['Inherited', 70]], rows, S.lsel)}${btnRow(['Add...', 'Remove', 'Properties', '|', 'Advanced...'])}</div>`;
    }
    function statusHTML(what) {
      return `<div class="gpm-sc"><p>This page shows the status of Active Directory and SYSVOL (DFSR) replication for this ${what} as it relates to Group Policy.</p><div class="gpm-hr"></div>
        <p class="gpm-sh">Status Details</p><p>DC01.${esc(DOM)} is the baseline domain controller for this domain.</p>
        ${S.detected ? `<p>Infrastructure Status was last gathered on ${esc(fmtDate(S.detected))}.</p><p>Replication in sync: 1 of 1 domain controller(s).</p>${lvHTML('gpm-box small', [['Domain Controller(s) with replication in sync', 300]], [{ key: 'dc', cells: [nameCell(svg(C_IN), 'DC01.' + DOM)] }], null)}`
          : `<p>No Infrastructure Status information exists for this ${what}.</p><p>Click Detect Now below to gather infrastructure status from all of the domain controllers in this domain.</p>`}
        <button class="gpm-b" data-detect="1">Detect Now</button></div>`;
    }
    function scopeHTML(x) {
      const ls = X.linksOf(w(), x.id).slice().sort((a, b) => A.canonical(a.dn).localeCompare(A.canonical(b.dn)));
      const rows = ls.map(l => { const c = A.container(w(), l.dn); return { key: 's:' + lkey(l), cells: [nameCell(c ? contIcon(c) : svg(FOLDER), locName(l.dn)), yn(l.enforced), yn(l.enabled), esc(A.canonical(l.dn))] }; });
      return `<div class="gpm-sc">
        <p class="gpm-sh">Links</p>
        <div class="gpm-row"><span>Display links in this location:</span><select class="gpm-s" aria-label="Display links in this location"><option>${esc(DOM)}</option></select></div>
        <p>The following sites, domains, and OUs are linked to this GPO:</p>
        ${lvHTML('gpm-box', [['Location', 200], ['Enforced', 70], ['Link Enabled', 86], ['Path', 260]], rows, S.lsel, false)}
        <div class="gpm-hr"></div>
        <p class="gpm-sh">Security Filtering</p>
        <p>The settings in this GPO can only apply to the following groups, users, and computers:</p>
        ${lvHTML('gpm-box small', [['Name', 300]], [{ key: 'sf:au', cells: [grp('Authenticated Users')] }], S.lsel)}
        ${btnRow(['Add...', 'Remove', 'Properties'])}
        <div class="gpm-hr"></div>
        <p class="gpm-sh">WMI Filtering</p>
        <p>This GPO is linked to the following WMI filter:</p>
        <div class="gpm-row"><select class="gpm-s gpm-wide" disabled aria-label="WMI filter"><option>&lt;none&gt;</option></select><button class="gpm-b" disabled>Open</button></div>
      </div>`;
    }
    function detailsHTML(x) {
      const uv = userVer(x), cv = compVer(x);
      const kv = [['Domain:', DOM], ['Owner:', x.owner], ['Created:', fmtDate(x.created)], ['Modified:', fmtDate(x.modified)], ['User version:', `${uv} (AD), ${uv} (SYSVOL)`], ['Computer version:', `${cv} (AD), ${cv} (SYSVOL)`], ['Unique ID:', x.id]];
      return `<div class="gpm-sc"><div class="gpm-det">${kv.map(([k, v]) => `<span>${esc(k)}</span><span>${esc(v)}</span>`).join('')}
        <span>GPO Status:</span><span><select class="gpm-s gpm-wide" data-status="1" aria-label="GPO Status">${STATUSES.map(s => `<option${s === x.status ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></span>
        <span class="gpm-top">Comment:</span><textarea class="gpm-ta" readonly rows="4" aria-label="Comment"></textarea></div></div>`;
    }
    function gpoDelegHTML() {
      const rows = [['Authenticated Users', 'Read (from Security Filtering)', 'No'], ['Domain Admins (MOCHI\\Domain Admins)', 'Edit settings, delete, modify security', 'No'], ['Enterprise Admins (MOCHI\\Enterprise Admins)', 'Edit settings, delete, modify security', 'No'], ['ENTERPRISE DOMAIN CONTROLLERS', 'Read', 'No'], ['SYSTEM', 'Edit settings, delete, modify security', 'No']]
        .map((r, i) => ({ key: 'd:' + i, cells: [grp(r[0]), esc(r[1]), r[2]] }));
      return `<div class="gpm-sc"><p>These groups and users have the specified permission for this GPO</p><p>Groups and users:</p>${lvHTML('gpm-box tall', [['Name', 260], ['Allowed Permissions', 250], ['Inherited', 70]], rows, S.lsel)}${btnRow(['Add...', 'Remove', 'Properties', '|', 'Advanced...'])}</div>`;
    }
    function folderDelegHTML(type) {
      const what = type === 'gpos' ? 'GPOs' : type === 'wmi' ? 'WMI filters' : 'Starter GPOs';
      const list = type === 'wmi' ? [['Domain Admins (MOCHI\\Domain Admins)', 'Full control'], ['Enterprise Admins (MOCHI\\Enterprise Admins)', 'Full control'], ['Group Policy Creator Owners (MOCHI\\Group Policy Creator Owners)', 'Creator owner']]
        : [['Domain Admins (MOCHI\\Domain Admins)', 'No'], ['Group Policy Creator Owners (MOCHI\\Group Policy Creator Owners)', 'No'], ['SYSTEM', 'No']];
      const rows = list.map((r, i) => ({ key: 'd:' + i, cells: [grp(r[0]), esc(r[1])] }));
      return `<div class="gpm-sc"><p>The following groups and users can create ${what} in this domain:</p><p>Groups and users:</p>${lvHTML('gpm-box', [['Name', 330], [type === 'wmi' ? 'Permission' : 'Inherited', 110]], rows, S.lsel)}${btnRow(['Add...', 'Remove'])}</div>`;
    }
    function contentsHTML(n) {
      const W = w();
      if (n.type === 'gpos') {
        const rows = W.gpo.gpos.slice().sort(byName).map(x => ({ key: 'g:' + x.id, cells: [nameCell(ico(GPO_IN, '', x.status === 'All settings disabled'), x.name), esc(ST_SHORT[x.status] || x.status), 'None', esc(fmtDate(x.modified)), esc(x.owner)] }));
        return lvHTML('', [['Name', 230], ['GPO Status', 140], ['WMI Filter', 80], ['Modified', 150], ['Owner', 240]], rows, S.lsel);
      }
      if (n.type === 'wmi') return lvHTML('', [['Name', 200], ['Description', 220], ['Author', 140], ['Modified Date', 150]], [], S.lsel);
      if (n.type === 'starter') {
        if (!S.starter) return `<div class="gpm-sc"><p>The Starter GPOs folder does not exist in this domain. Click the button below to create this folder.</p><button class="gpm-b" data-starter="1">Create Starter GPOs Folder</button></div>`;
        return lvHTML('', [['Name', 220], ['GPO Status', 130], ['Author', 140], ['Modified Date', 150]], [], S.lsel);
      }
      if (n.type === 'model') return lvHTML('', [['Name', 220], ['Last Refresh Time', 180]], [], S.lsel);
      if (n.type === 'results') return lvHTML('', [['Name', 200], ['User', 150], ['Computer', 150], ['Last Refresh Time', 170]], [], S.lsel);
      const rows = kidsOf(S.at).map(k => { const m = info(k); return m && { key: k, cells: [nameCell(m.icon, m.name)] }; }).filter(Boolean);
      return lvHTML('', [['Name', 320]], rows, S.lsel);
    }
    // The Settings tab: an HTML report laid out like the one GPMC generates.
    function reportHTML(x) {
      const W = w(), ids = [];
      const sec = (id, lvl, color, title, body) => {
        ids.push(id);
        const hid = S.repHide.has(id);
        return `<div class="gpm-rs${hid ? ' gpm-hid' : ''}" data-rs="${esc(id)}"><div class="gpm-rh gpm-c${color} gpm-l${lvl}"><span>${esc(title)}</span><a class="gpm-rx" data-rx="${esc(id)}" href="#">${hid ? 'show' : 'hide'}</a></div><div class="gpm-rb">${body}</div></div>`;
      };
      const table = (lvl, widths, head, rows, cls) => `<table class="gpm-rt gpm-l${lvl}${cls ? ' ' + cls : ''}"><colgroup>${widths.map(p => `<col style="width:${p}%">`).join('')}</colgroup>${head ? `<thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.join('')}</tbody></table>`;
      const tr = cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
      const uv = userVer(x), cv = compVer(x);
      const details = table(1, [32, 68], null, [['Domain', esc(DOM)], ['Owner', esc(x.owner)], ['Created', esc(fmtDate(x.created))], ['Modified', esc(fmtDate(x.modified))], ['User Revisions', `${uv} (AD), ${uv} (SYSVOL)`], ['Computer Revisions', `${cv} (AD), ${cv} (SYSVOL)`], ['Unique ID', esc(x.id)], ['GPO Status', esc(ST_SHORT[x.status] || x.status)]].map(tr), 'gpm-info');
      const links = X.linksOf(W, x.id).slice().sort((a, b) => A.canonical(a.dn).localeCompare(A.canonical(b.dn)));
      const linksBody = table(1, [24, 14, 16, 46], ['Location', 'Enforced', 'Link Status', 'Path'], links.length ? links.map(l => tr([esc(locName(l.dn)), yn(l.enforced), l.enabled ? 'Enabled' : 'Disabled', esc(A.canonical(l.dn))])) : [tr(['None', '', '', ''])])
        + '<p class="gpm-rp gpm-l1">This list only includes links in the domain of the GPO.</p>';
      const sfBody = '<p class="gpm-rp gpm-l1">The settings in this GPO can only apply to the following groups, users, and computers:</p>' + table(1, [100], ['Name'], [tr(['NT AUTHORITY\\Authenticated Users'])]);
      const dgBody = '<p class="gpm-rp gpm-l1">These groups and users have the specified permission for this GPO</p>' + table(1, [46, 40, 14], ['Name', 'Allowed Permissions', 'Inherited'],
        [['MOCHI\\Domain Admins', 'Edit settings, delete, modify security', 'No'], ['MOCHI\\Enterprise Admins', 'Edit settings, delete, modify security', 'No'], ['NT AUTHORITY\\Authenticated Users', 'Read (from Security Filtering)', 'No'], ['NT AUTHORITY\\ENTERPRISE DOMAIN CONTROLLERS', 'Read', 'No'], ['NT AUTHORITY\\SYSTEM', 'Edit settings, delete, modify security', 'No']].map(r => tr(r.map(esc))));
      const general = sec('general', 0, 0, 'General', sec('g/details', 1, 4, 'Details', details) + sec('g/links', 1, 4, 'Links', linksBody) + sec('g/sf', 1, 4, 'Security Filtering', sfBody) + sec('g/deleg', 1, 4, 'Delegation', dgBody));
      const cat = name => { const i = name.indexOf(':'); return (i < 0 ? 'Other' : name.slice(0, i)).replace(/\b\w/g, c => c.toUpperCase()); };
      const secTable = (lvl, list) => table(lvl, [62, 38], ['Policy', 'Setting'], list.slice().sort(byName).map(g => tr([esc(g.name), esc(fmtSec(g, x.settings[g.key]))])));
      const admTable = (lvl, list) => table(lvl, [52, 16, 32], ['Policy', 'Setting', 'Comment'], list.slice().sort(byName).map(g => {
        const v = x.settings[g.key];
        let r = tr([esc(g.name), esc(v.state), esc(v.comment || '')]);
        if (v.state === 'Enabled' && g.opts && g.opts.length) r += `<tr><td colspan="3"><table class="gpm-rt gpm-frame"><tbody>${g.opts.map(o => tr([esc(o.label), esc(optVal(o, v))])).join('')}</tbody></table></td></tr>`;
        return r;
      }));
      function side(sd, id) {
        const defs = X.GP.filter(g => g.path[0] === sd && x.settings[g.key] !== undefined && x.settings[g.key] !== null);
        if (!defs.length) return '<p class="gpm-none">No settings defined.</p>';
        const secs = defs.filter(g => g.kind === 'sec'), adms = defs.filter(g => g.kind === 'adm');
        let pol = '';
        if (secs.length) {
          let ss = '';
          for (const [name, list] of groupBy(secs, g => g.path.slice(4).join('/'))) {
            const body = /Security Options$/.test(name) ? [...groupBy(list, g => cat(g.name))].map(([c, l]) => sec(`${id}/so/${c}`, 5, 5, c, secTable(5, l))).join('') : secTable(4, list);
            ss += sec(`${id}/s/${name}`, 4, 4, name, body);
          }
          pol += sec(`${id}/ws`, 2, 2, 'Windows Settings', sec(`${id}/ss`, 3, 3, 'Security Settings', ss));
        }
        if (adms.length) {
          let at = '<p class="gpm-rp gpm-l2">Policy definitions (ADMX files) retrieved from the local computer.</p>';
          for (const [name, list] of [...groupBy(adms, g => g.path.slice(3).join('/'))].sort((a, b) => a[0].localeCompare(b[0]))) at += sec(`${id}/a/${name}`, 3, 3, name, admTable(3, list));
          pol += sec(`${id}/at`, 2, 2, AT, at);
        }
        return sec(`${id}/pol`, 1, 1, 'Policies', pol);
      }
      const compOff = x.status === 'Computer configuration settings disabled' || x.status === 'All settings disabled';
      const userOff = x.status === 'User configuration settings disabled' || x.status === 'All settings disabled';
      const cc = sec('cc', 0, 0, `Computer Configuration (${compOff ? 'Disabled' : 'Enabled'})`, side(CC, 'cc'));
      const ucs = sec('uc', 0, 0, `User Configuration (${userOff ? 'Disabled' : 'Enabled'})`, side(UC, 'uc'));
      const any = ids.some(i => S.repHide.has(i));
      // the report is "collected" when first shown, on Refresh, and when the GPO or its links change
      const dsig = x.id + JSON.stringify([x.name, x.status, x.ver, x.modified, X.linksOf(W, x.id)]);
      if (dsig !== S.repSig) { S.repSig = dsig; S.repTime = Date.now(); }
      return `<div class="gpm-rep" tabindex="0" aria-label="Settings report"><div class="gpm-rname">${esc(x.name)}</div><div class="gpm-rtop"><span class="gpm-rdt">Data collected on: ${esc(fmtDate(S.repTime))}</span><a class="gpm-rall" data-rall="1" href="#">${any ? 'show all' : 'hide all'}</a></div>${general}${cc}${ucs}</div>`;
    }
    function pageHTML(n, t) {
      if (n.type === 'cont') return t === 'Status' ? statusHTML('domain') : t === 'Group Policy Inheritance' ? inheritHTML(n.c) : t === 'Delegation' ? contDelegHTML(n.c) : linkedHTML(n.c);
      if (n.type === 'link' || n.type === 'gpo') return t === 'Details' ? detailsHTML(n.x) : t === 'Settings' ? reportHTML(n.x) : t === 'Delegation' ? gpoDelegHTML() : t === 'Status' ? statusHTML('GPO') : scopeHTML(n.x);
      return t === 'Delegation' ? folderDelegHTML(n.type) : contentsHTML(n);
    }
    const SCROLLER = '.gpm-sc, .gpm-rep, .gpm-lv';
    function renderRes() {
      const n = info(S.at); if (!n) return;
      const t = curTab(n), sig = S.at + '|' + t;
      const old = pg.querySelector(SCROLLER), keep = sig === S.last && old ? [old.scrollTop, old.scrollLeft] : null;
      const focused = pg.contains(document.activeElement);
      hd.textContent = n.head || n.name;
      tabsEl.innerHTML = tabsFor(n).map(x => `<button class="gpm-tab${x === t ? ' on' : ''}" role="tab" aria-selected="${x === t}" tabindex="${x === t ? 0 : -1}" data-tab="${esc(x)}">${esc(x)}</button>`).join('');
      const on = tabsEl.querySelector('.gpm-tab.on'); // one row of tabs that scrolls sideways in a narrow window: keep the open one in view
      if (on) { const r = on.offsetLeft + on.offsetWidth + 6 - tabsEl.clientWidth; if (on.offsetLeft - 6 < tabsEl.scrollLeft) tabsEl.scrollLeft = Math.max(0, on.offsetLeft - 6); else if (r > tabsEl.scrollLeft) tabsEl.scrollLeft = r; }
      if (sig !== S.last) S.repSig = null;
      pg.innerHTML = pageHTML(n, t);
      S.last = sig;
      if (keep) { const s2 = pg.querySelector(SCROLLER); if (s2) { s2.scrollTop = keep[0]; s2.scrollLeft = keep[1]; } }
      if (focused) { const lv = pg.querySelector('.gpm-lv'); if (lv) lv.focus({ preventScroll: true }); }
      syncArrows(); tools();
    }
    function fixAt() {
      if (info(S.at)) return;
      if (S.at.startsWith('l:')) { const ck2 = 'c:' + S.at.slice(S.at.indexOf('@') + 1); S.at = contOf(ck2) ? ck2 : ckey(ROOT); }
      else if (S.at.startsWith('g:')) S.at = '#gpos';
      else S.at = ckey(ROOT);
      S.lsel = null;
    }
    function render() {
      const W = w(); if (!W || !W.gpo) return;
      fixAt();
      $('.mmc-main').classList.toggle('notree', !S.tree);
      treeEl.style.width = S.treeW + 'px';
      const ts = treeEl.scrollTop;
      treeEl.innerHTML = treeHTML('#root', kidsOf, info, k => S.open.has(k), S.at);
      treeEl.scrollTop = ts;
      renderRes();
    }
    function go(k, opt) {
      opt = opt || {};
      if (!info(k)) return;
      const moved = k !== S.at;
      if (moved && opt.hist !== false) { S.back.push(S.at); if (S.back.length > 50) S.back.shift(); S.fwd = []; }
      S.at = k; if (moved) S.lsel = null;
      reveal(k); render(); viewed();
      if (moved && k.startsWith('l:') && !PREF.noLinkMsg) linkNotice();
    }
    function toggle(k) {
      if (S.open.has(k)) { S.open.delete(k); if (isBelow(S.at, k)) { go(k); return; } }
      else S.open.add(k);
      render();
    }
    function setTab(t) { const n = info(S.at); if (!n || curTab(n) === t) return; S.tab[tgroup(n)] = t; S.lsel = null; renderRes(); viewed(); }
    function refresh() { S.repSig = null; render(); viewed(); }
    function help() { if (ctx.help) ctx.help('gpo'); }
    const me = { render: () => render() };
    LIVE.add(me);
    function changed() { if (ctx.changed) ctx.changed(); render(); LIVE.forEach(i => { if (i !== me) i.render(); }); }
    function linkNotice() {
      K.msg('You have selected a link to a Group Policy Object (GPO). Except for changes to link properties, changes you make here are global to the GPO, and will impact all other locations where this GPO is linked.', {
        icon: 'info', extra: `<div class="gpm-dont">${ck('nl_dont', 'Do not show this message again', false)}</div>`,
        onClose: d => { const c = d.v('nl_dont'); if (c && c.checked) PREF.noLinkMsg = true; },
      });
    }

    // ---------- selection in the details lists ----------
    function selectRow(k) {
      S.lsel = k;
      pg.querySelectorAll('.gpm-lv tbody tr').forEach(tr => tr.classList.toggle('sel', dec(tr.dataset.k) === k));
      syncArrows(); tools();
    }
    function syncArrows() {
      const box = pg.querySelector('.gpm-arr'); if (!box) return;
      const l = S.lsel && S.lsel.startsWith('l:') ? linkOf(S.lsel) : null;
      const ls = l ? X.linksAt(w(), l.dn) : [], i = l ? ls.indexOf(l) : -1;
      box.querySelectorAll('[data-mv]').forEach(b => { const m = b.dataset.mv; b.disabled = !l || (m === 'top' || m === 'up' ? i <= 0 : i >= ls.length - 1); });
    }
    function target() { // what Delete and the Action menu work on: the selected row in the details pane, or the tree's node
      if (S.pane === 'list' && S.lsel) return S.lsel;
      return S.at;
    }
    function tools() {
      const k = target();
      const st = { back: S.back.length > 0, fwd: S.fwd.length > 0, up: !!parentOf(S.at), tree: true, delete: k.startsWith('l:') || k.startsWith('g:'), refresh: true, help: true };
      root.querySelectorAll('.mmc-tools [data-t]').forEach(b => { b.disabled = !st[b.dataset.t]; });
    }
    function openRow(k) {
      if (k.startsWith('i:')) { go(k.slice(2)); return; }
      if (k.startsWith('s:') || k.startsWith('d:') || k.startsWith('sf:') || k === 'dc') return;
      if (info(k)) go(k);
    }

    // ---------- menus ----------
    const viewItems = () => [{ label: 'Large Icons', dis: true }, { label: 'Small Icons', dis: true }, { label: 'List', dis: true }, { label: 'Detail', radio: true }, SEP, { label: 'Customize...', dis: true }];
    function barItems(key) {
      if (key === 'file') return [{ label: 'New', dis: true }, { label: 'Open...', dis: true }, { label: 'Save', dis: true }, { label: 'Save As...', dis: true }, SEP, { label: 'Add/Remove Snap-in...', dis: true }, { label: 'Options...', dis: true }, SEP, { label: '1 C:\\Windows\\system32\\gpmc.msc', dis: true }, SEP, { label: 'Exit', fn: () => { K.closeAll(); if (ctx.close) ctx.close(); } }];
      if (key === 'action') return S.pane === 'list' && S.lsel ? rowMenu(S.lsel) : nodeMenu(S.at);
      if (key === 'view') return viewItems();
      if (key === 'window') return [{ label: 'New Window', dis: true }, { label: 'Cascade', dis: true }, { label: 'Tile Horizontally', dis: true }, { label: 'Arrange Icons', dis: true }, SEP, { label: '1 Group Policy Management', radio: true }];
      return [{ label: 'Help Topics', fn: help }, { label: 'TechCenter Web Site', dis: true }, SEP, { label: 'About Microsoft Management Console...', fn: about }, { label: 'About Group Policy Management...', fn: about }];
    }
    function about() {
      K.dialog({
        title: 'About Group Policy Management', width: 420, cls: 'xabout', buttons: [['ok', 'OK', { def: true }]],
        body: `<div class="xmsg-m"><i class="xmsg-i">${svg(GPO_IN)}</i><div class="xmsg-tx"><p><b>Group Policy Management</b></p><p>A practice copy of the Group Policy Management Console (gpmc.msc) for Mochi Help Desk. It looks and works like the console on Windows Server 2025, but the domain ${esc(DOM)} only exists in your browser.</p></div></div>`,
      });
    }
    function nodeMenu(k) {
      const n = info(k);
      const VIEW = { label: 'View', sub: viewItems() }, NW = { label: 'New Window from Here', dis: true }, REF = { label: 'Refresh', fn: refresh }, HELP = { label: 'Help', fn: help }, EXP = { label: 'Export List...', dis: true };
      if (!n) return [HELP];
      switch (n.type) {
        case 'root': return [{ label: 'Add Forest...', dis: true }, SEP, VIEW, NW, SEP, REF, SEP, { label: 'Options...', dis: true }, HELP];
        case 'forest': return [{ label: 'Search...', dis: true }, { label: 'Change Domain Controller...', dis: true }, SEP, VIEW, NW, SEP, REF, SEP, HELP];
        case 'domains': return [{ label: 'Show Domains...', dis: true }, SEP, VIEW, NW, SEP, REF, SEP, HELP];
        case 'sites': return [{ label: 'Show Sites...', dis: true }, SEP, VIEW, NW, SEP, REF, SEP, HELP];
        case 'model': return [{ label: 'Group Policy Modeling Wizard...', dis: true }, SEP, VIEW, NW, SEP, REF, EXP, SEP, HELP];
        case 'results': return [{ label: 'Group Policy Results Wizard...', dis: true }, SEP, VIEW, NW, SEP, REF, EXP, SEP, HELP];
        case 'gpos': return [{ label: 'New', fn: newGpo }, { label: 'Back Up All...', dis: true }, { label: 'Manage Backups...', dis: true }, { label: 'Open Migration Table Editor', dis: true }, SEP, VIEW, NW, SEP, REF, EXP, SEP, HELP];
        case 'wmi': return [{ label: 'New...', dis: true }, { label: 'Import...', dis: true }, SEP, VIEW, NW, SEP, REF, EXP, SEP, HELP];
        case 'starter': return [{ label: 'New', dis: true }, { label: 'Load Starter GPO...', dis: true }, { label: 'Manage Backups...', dis: true }, SEP, VIEW, NW, SEP, REF, EXP, SEP, HELP];
        case 'cont': return contMenu(n.c);
        case 'link': return linkMenu(n.l, 'tree');
        case 'gpo': return gpoMenu(n.x, 'tree');
      }
      return [HELP];
    }
    function contMenu(c) {
      const dn = c.dn, dom = c.kind === 'domain';
      const it = [
        { label: 'Create a GPO in this domain, and Link it here...', fn: () => createLinked(dn) },
        { label: 'Link an Existing GPO...', fn: () => linkExisting(dn) },
        { label: 'Block Inheritance', check: X.isBlockedOU(w(), dn), fn: () => toggleBlock(dn) },
      ];
      if (!dom) it.push({ label: 'Group Policy Update...', fn: () => gpUpdate(c) });
      it.push(SEP, { label: 'Group Policy Modeling Wizard...', dis: true }, SEP, { label: 'New Organizational Unit', dis: true });
      if (dom) it.push({ label: 'Search...', dis: true }, { label: 'Change Domain Controller...', dis: true }, { label: 'Remove', dis: true }, { label: 'Active Directory Users and Computers...', fn: () => { if (ctx.open) ctx.open('aduc'); } });
      it.push(SEP, { label: 'View', sub: viewItems() }, { label: 'New Window from Here', dis: true }, SEP);
      if (!dom) it.push({ label: 'Delete', dis: true }, { label: 'Rename', dis: true });
      it.push({ label: 'Refresh', fn: refresh }, SEP, { label: 'Properties', dis: true }, SEP, { label: 'Help', fn: help });
      return it;
    }
    function linkMenu(l, where) {
      const x = X.gpo(w(), l.gpo);
      return [
        { label: 'Edit...', fn: () => edit(x) },
        { label: 'Enforced', check: !!l.enforced, fn: () => setLink(l, 'enforced') },
        { label: 'Link Enabled', check: !!l.enabled, fn: () => setLink(l, 'enabled') },
        { label: 'Save Report...', dis: true }, SEP,
        { label: 'View', sub: viewItems() }, { label: 'New Window from Here', dis: true }, SEP,
        { label: 'Delete', fn: () => deleteLink(l) }, { label: 'Rename', fn: () => rename(lkey(l), where) }, { label: 'Refresh', fn: refresh }, SEP,
        { label: 'Help', fn: help },
      ];
    }
    function gpoMenu(x, where) {
      return [
        { label: 'Edit...', fn: () => edit(x) },
        { label: 'GPO Status', sub: STATUSES.map(s => ({ label: s, check: x.status === s, fn: () => setStatus(x, s) })) },
        { label: 'Back Up...', dis: true }, { label: 'Restore from Backup...', dis: true }, { label: 'Import Settings...', dis: true }, { label: 'Save Report...', dis: true }, SEP,
        { label: 'View', sub: viewItems() }, { label: 'New Window from Here', dis: true }, SEP,
        { label: 'Copy', dis: true }, { label: 'Delete', fn: () => deleteGpo(x) }, { label: 'Rename', fn: () => rename('g:' + x.id, where) }, { label: 'Refresh', fn: refresh }, SEP,
        { label: 'Help', fn: help },
      ];
    }
    function rowMenu(k) {
      if (!k) return nodeMenu(S.at);
      if (k.startsWith('l:')) { const l = linkOf(k); return l ? linkMenu(l, 'list') : []; }
      if (k.startsWith('g:')) { const x = gpoOf(k); return x ? gpoMenu(x, 'list') : []; }
      if (k.startsWith('s:')) { const l = linkOf(k.slice(2)); return l ? [{ label: 'Enforced', check: !!l.enforced, fn: () => setLink(l, 'enforced') }, { label: 'Link Enabled', check: !!l.enabled, fn: () => setLink(l, 'enabled') }, SEP, { label: 'Delete Link(s)', fn: () => deleteLink(l) }] : []; }
      if (k.startsWith('i:')) { const x = gpoOf(k.slice(2)); return x ? [{ label: 'Edit...', fn: () => edit(x) }, SEP, { label: 'Save Report...', dis: true }, SEP, { label: 'Help', fn: help }] : []; }
      if (k.startsWith('d:') || k.startsWith('sf:') || k === 'dc') return [{ label: 'Properties', dis: true }, SEP, { label: 'Help', fn: help }];
      return nodeMenu(k);
    }

    // ---------- actions ----------
    function edit(x) { if (x && ctx.open) ctx.open('gpme', x.id); }
    function newGpoDlg(onOk) {
      K.dialog({
        title: 'New GPO', width: 380,
        body: `${lbl('Name:')}${tb('ng_name', 'New Group Policy Object', 'maxlength="255" data-sel')}<div class="xsp"></div><div class="xsp"></div>${lbl('Source Starter GPO:')}<select class="xs" id="ng_src" aria-label="Source Starter GPO"><option>(none)</option></select><div class="xsp"></div>`,
        onOpen: d => { const i = d.v('ng_name'); if (i) { i.focus(); i.select(); } },
        onButton: (k, d) => { if (k === 'ok') return onOk(d.v('ng_name').value.trim(), d); },
      });
    }
    function createLinked(dn) {
      newGpoDlg((name, d) => {
        let x = null;
        const ok = K.attempt(() => { x = X.gpoCreate(w(), name, 'gui'); X.link(w(), x, dn, 'gui'); }, d);
        if (x) { S.open.add(ckey(dn)); changed(); }
        return ok ? undefined : false;
      });
    }
    function newGpo() {
      newGpoDlg((name, d) => {
        let x = null;
        const ok = K.attempt(() => { x = X.gpoCreate(w(), name, 'gui'); }, d);
        if (x) { S.open.add('#gpos'); changed(); }
        return ok ? undefined : false;
      });
    }
    function linkExisting(dn) {
      const list = w().gpo.gpos.slice().sort(byName);
      K.dialog({
        title: 'Select GPO', width: 430,
        body: `${lbl('Look in this domain:')}<select class="xs" id="sg_dom" aria-label="Look in this domain"><option>${esc(DOM)}</option></select><div class="xsp"></div>${lbl('Group Policy objects:')}${K.listView('sg', [['Name', 370]], list.map(x => ({ key: x.id, cells: [nameCell(svg(GPO_IN), x.name)] })))}`,
        onOpen: d => K.wireList(d, '.sg', () => d.q('.xd-f [data-b=ok]').click()),
        onButton: (k, d) => {
          if (k !== 'ok') return;
          const id = K.selKeys(d, '.sg')[0]; if (!id) return false;
          const x = X.gpo(w(), id); if (!x) return false;
          const ok = K.attempt(() => X.link(w(), x, dn, 'gui'), d);
          if (ok) { S.open.add(ckey(dn)); changed(); }
          return ok ? undefined : false;
        },
      });
    }
    function toggleBlock(dn) { K.attempt(() => X.setBlocked(w(), dn, !X.isBlockedOU(w(), dn), 'gui')); changed(); }
    function gpUpdate(c) {
      const comps = w().objects.filter(o => o.type === 'computer' && A.isUnder(o.parent, c.dn)).sort(byName);
      K.msg(`Are you sure you want to schedule a Group Policy refresh on all computers in the OU "${c.name}" and on all users logged onto these computers?\n\nNumber of computers: ${comps.length}`, {
        title: 'Force Group Policy update', icon: 'ques', buttons: [['yes', 'Yes', { def: true }], ['no', 'No']],
        onButton: k => { if (k === 'yes') setTimeout(() => gpResults(c, comps), 250); },
      });
    }
    function gpResults(c, comps) {
      const n = comps.length;
      K.dialog({
        title: 'Remote Group Policy update results', width: 540, cls: 'gpm-dlg', buttons: [['save', 'Save...', { dis: true, left: true }], ['close', 'Close', { def: true }]],
        body: `<p>The remote Group Policy update was scheduled on the computers in the OU "${esc(c.name)}".</p>
          <div class="gpm-kv"><span>Total number of computers:</span><b>${n}</b><span>Group Policy update was successfully scheduled on:</span><b>${n}</b><span>Group Policy update failed on:</span><b>0</b></div>
          ${lbl('Computers:')}${K.listView('gr', [['Computer Name', 220], ['Status', 90], ['Error Description', 150]], comps.map(o => ({ key: o.id, cells: [nameCell(svg(C_IN), `${o.name}.${DOM}`), 'Succeeded', ''] })), { empty: 'There are no computers in this OU.' })}`,
        onOpen: d => K.wireList(d, '.gr'),
      });
    }
    function setLink(l, attr) { K.attempt(() => X.linkSet(w(), l, { [attr]: !l[attr] }, 'gui')); changed(); }
    function deleteLink(l) {
      const x = X.gpo(w(), l.gpo); if (!x) return;
      K.msg('Do you want to delete this link(s)? This will not delete the GPO itself.', {
        icon: 'ques', buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel']],
        onButton: k => {
          if (k !== 'ok') return;
          const was = lkey(l);
          K.attempt(() => X.unlink(w(), x, l.dn, 'gui'));
          if (S.at === was) S.at = ckey(l.dn);
          if (S.lsel && S.lsel.replace(/^[is]:/, '') === was) S.lsel = null;
          changed();
        },
      });
    }
    function deleteGpo(x) {
      K.msg('Do you want to delete this GPO and all links to it in this domain? This will not delete links in other domains.', {
        icon: 'ques', buttons: [['yes', 'Yes', { def: true }], ['no', 'No']],
        onButton: k => {
          if (k !== 'yes') return;
          if (K.attempt(() => X.gpoDelete(w(), x, 'gui'))) {
            if (S.at === 'g:' + x.id) S.at = '#gpos';
            else if (S.at.startsWith('l:' + x.id + '@')) S.at = 'c:' + S.at.slice(S.at.indexOf('@') + 1);
            if (S.lsel && S.lsel.includes(x.id)) S.lsel = null;
          }
          changed();
        },
      });
    }
    function setStatus(x, s) { K.attempt(() => X.gpoSetStatus(w(), x, s, 'gui')); changed(); }
    function rename(k, where) {
      const x = gpoOf(k); if (!x) return;
      let span = null;
      if (where === 'list') { const lv = pg.querySelector('.gpm-lv'), tr = lv && rowEl(lv, k); span = tr && tr.querySelector('.nm > span'); }
      if (!span) { reveal(k); render(); const tn = [...treeEl.querySelectorAll('.tn')].find(t => dec(t.dataset.k) === k); span = tn && tn.querySelector('.tl'); where = 'tree'; }
      if (!span) return;
      inlineEdit(span, x.name, v => {
        v = (v || '').trim();
        // GPO names are unique in the domain (SEC.gpo finds GPOs by name), so refuse a name another GPO already has
        const dup = v && w().gpo.gpos.find(g => g !== x && g.name.toLowerCase() === v.toLowerCase());
        if (dup) { render(); K.errorBox(`A GPO named "${v}" already exists in this domain.`); return; }
        if (v && v !== x.name) { K.attempt(() => X.gpoRename(w(), x, v, 'gui')); changed(); } else render();
        const f = where === 'list' ? pg.querySelector('.gpm-lv') : treeEl; if (f) f.focus({ preventScroll: true });
      });
    }
    function moveLink(l, how) {
      const W = w(), ls = X.linksAt(W, l.dn), i = ls.indexOf(l);
      const j = clamp(how === 'top' ? 0 : how === 'up' ? i - 1 : how === 'down' ? i + 1 : ls.length - 1, 0, ls.length - 1);
      if (i < 0 || j === i) return;
      ls.splice(i, 1); ls.splice(j, 0, l);
      K.attempt(() => ls.forEach((y, n) => { if (y.order !== n + 1) X.linkSet(W, y, { order: n + 1 }, 'gui'); }));
      changed();
    }
    function del(k) {
      if (k.startsWith('l:')) { const l = linkOf(k); if (l) deleteLink(l); }
      else if (k.startsWith('g:')) { const x = gpoOf(k); if (x) deleteGpo(x); }
    }
    // report sections: hide / show
    function setSec(s, hid) { s.classList.toggle('gpm-hid', hid); const a = s.querySelector(':scope > .gpm-rh .gpm-rx'); if (a) a.textContent = hid ? 'show' : 'hide'; if (hid) S.repHide.add(s.dataset.rs); else S.repHide.delete(s.dataset.rs); }
    function syncAll() { const a = pg.querySelector('[data-rall]'); if (a) a.textContent = [...pg.querySelectorAll('.gpm-rs')].some(s => s.classList.contains('gpm-hid')) ? 'show all' : 'hide all'; }

    // ---------- mouse and keyboard ----------
    wireTree(treeEl, {
      cur: () => S.at, go, toggle, kidsOf, isOpen: k => S.open.has(k), parent: parentOf,
      menu: (k, x, y) => K.openMenu(nodeMenu(k), x, y),
      del: k => del(k), rename: k => { if (k.startsWith('l:') || k.startsWith('g:')) rename(k, 'tree'); },
      focus: () => { S.pane = 'tree'; tools(); },
    });
    wireLV(pg, {
      sel: () => S.lsel, select: selectRow, open: openRow,
      menu: (k, x, y) => K.openMenu(rowMenu(k), x, y),
      del: k => { if (k.startsWith('l:') || k.startsWith('g:')) del(k); },
      rename: k => { if (k.startsWith('l:') || k.startsWith('g:')) rename(k, 'list'); },
    });
    pg.addEventListener('focusin', e => { if (e.target.closest('.gpm-lv')) { S.pane = 'list'; tools(); } });
    pg.addEventListener('click', e => {
      const mv = e.target.closest('[data-mv]'); if (mv) { if (!mv.disabled) { const l = linkOf(S.lsel); if (l) moveLink(l, mv.dataset.mv); } return; }
      const rx = e.target.closest('[data-rx]'); if (rx) { e.preventDefault(); const s = rx.closest('.gpm-rs'); if (s) setSec(s, !s.classList.contains('gpm-hid')); syncAll(); return; }
      if (e.target.closest('[data-rall]')) { e.preventDefault(); const secs = [...pg.querySelectorAll('.gpm-rs')], show = secs.some(s => s.classList.contains('gpm-hid')); secs.forEach(s => setSec(s, !show)); syncAll(); return; }
      if (e.target.closest('[data-detect]')) { S.detected = Date.now(); renderRes(); return; }
      if (e.target.closest('[data-starter]')) { S.starter = true; renderRes(); }
    });
    pg.addEventListener('change', e => { const s = e.target.closest('select[data-status]'); if (s) { const x = gpoOf(S.at); if (x) setStatus(x, s.value); } });
    tabsEl.addEventListener('click', e => { const b = e.target.closest('.gpm-tab'); if (b) { setTab(b.dataset.tab); const on = tabsEl.querySelector('.gpm-tab.on'); if (on) on.focus(); } });
    tabsEl.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const n = info(S.at), ts = tabsFor(n), i = ts.indexOf(curTab(n));
      setTab(ts[(i + (e.key === 'ArrowRight' ? 1 : -1) + ts.length) % ts.length]);
      const on = tabsEl.querySelector('.gpm-tab.on'); if (on) on.focus();
    });
    root.querySelector('.mmc-tools').addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b || b.disabled) return;
      switch (b.dataset.t) {
        case 'back': if (S.back.length) { S.fwd.push(S.at); go(S.back.pop(), { hist: false }); } break;
        case 'fwd': if (S.fwd.length) { S.back.push(S.at); go(S.fwd.pop(), { hist: false }); } break;
        case 'up': { const p = parentOf(S.at); if (p) go(p); break; }
        case 'tree': S.tree = !S.tree; render(); break;
        case 'delete': del(target()); break;
        case 'refresh': refresh(); break;
        case 'help': help(); break;
      }
    });
    wireSplit(root, mmc, treeEl, () => S.treeW, v => { S.treeW = v; });
    mmc.addEventListener('keydown', e => { if (e.key === 'F5') { e.preventDefault(); refresh(); } });

    render();
    return {
      render: () => render(),
      closeDialogs: () => K.closeAll(),
      busy: () => K.busy(),
      onOpen(arg) {
        const W = w();
        if (arg && W && W.gpo) {
          const c = A.container(W, arg);
          if (c && (c.kind === 'ou' || c.kind === 'domain')) { go(ckey(c.dn)); return; }
          const x = X.gpo(W, arg); if (x) { go('g:' + x.id); return; }
        }
        render();
      },
    };
  }

  // =====================================================================================
  // Group Policy Management Editor
  // =====================================================================================
  // Folders that show in the editor tree on top of SEC.GP paths and SEC.GP_FOLDERS (so the tree looks like the real one).
  const EXTRA_FOLDERS = [
    [CC, 'Policies', 'Software Settings', 'Software installation'], [UC, 'Policies', 'Software Settings', 'Software installation'],
    [CC, 'Policies', 'Windows Settings', 'Policy-based QoS'],
    ...['Wired Network (IEEE 802.3) Policies', 'Network List Manager Policies', 'Wireless Network (IEEE 802.11) Policies', 'Application Control Policies', 'IP Security Policies on Active Directory (MOCHI.LOCAL)']
      .map(n => [CC, 'Policies', 'Windows Settings', SS, n]),
    [UC, 'Policies', 'Windows Settings', SS, 'Public Key Policies'], [UC, 'Policies', 'Windows Settings', SS, 'Software Restriction Policies'],
    [UC, 'Policies', 'Windows Settings', 'Scripts (Logon/Logoff)'], [UC, 'Policies', 'Windows Settings', 'Folder Redirection'], [UC, 'Policies', 'Windows Settings', 'Policy-based QoS'], [UC, 'Policies', 'Windows Settings', 'Deployed Printers'],
    ...['Environment', 'Files', 'Folders', 'Ini Files', 'Registry', 'Network Shares', 'Shortcuts'].map(n => [CC, 'Preferences', 'Windows Settings', n]),
    ...['Data Sources', 'Devices', 'Folder Options', 'Local Users and Groups', 'Network Options', 'Power Options', 'Printers', 'Scheduled Tasks', 'Services'].map(n => [CC, 'Preferences', 'Control Panel Settings', n]),
    ...['Applications', 'Drive Maps', 'Environment', 'Files', 'Folders', 'Ini Files', 'Registry', 'Shortcuts'].map(n => [UC, 'Preferences', 'Windows Settings', n]),
    ...['Data Sources', 'Devices', 'Folder Options', 'Internet Settings', 'Local Users and Groups', 'Network Options', 'Power Options', 'Printers', 'Regional Options', 'Scheduled Tasks', 'Start Menu'].map(n => [UC, 'Preferences', 'Control Panel Settings', n]),
  ];
  const ORDER = ['Policies', 'Preferences', 'Software Settings', 'Windows Settings', AT, 'Control Panel Settings', 'Software installation', 'Name Resolution Policy', 'Scripts (Startup/Shutdown)', 'Scripts (Logon/Logoff)', 'Folder Redirection',
    'Deployed Printers', SS, 'Policy-based QoS', 'Account Policies', 'Local Policies', 'Event Log', 'Restricted Groups', 'System Services', 'Registry', 'File System', 'Wired Network (IEEE 802.3) Policies',
    'Windows Defender Firewall with Advanced Security', 'Network List Manager Policies', 'Wireless Network (IEEE 802.11) Policies', 'Public Key Policies', 'Software Restriction Policies', 'Application Control Policies',
    'IP Security Policies on Active Directory (MOCHI.LOCAL)', 'Advanced Audit Policy Configuration', 'Password Policy', 'Account Lockout Policy', 'Kerberos Policy', 'Audit Policy', 'User Rights Assignment', 'Security Options'];
  const DESC = {
    'Account Policies': 'Password and account lockout policies', 'Local Policies': 'Auditing, user rights and security options policies', 'Event Log': 'Event Log', 'Restricted Groups': 'Restricted Groups',
    'System Services': 'System service settings', 'Registry': 'Registry security settings', 'File System': 'File security settings', 'Windows Defender Firewall with Advanced Security': 'Windows Defender Firewall with Advanced Security',
    'Advanced Audit Policy Configuration': 'Advanced Audit Policy Configuration', 'Password Policy': 'Password Policy', 'Account Lockout Policy': 'Account Lockout Policy', 'Kerberos Policy': 'Kerberos Policy',
    'Audit Policy': 'Audit Policy', 'User Rights Assignment': 'User Rights Assignments', 'Security Options': 'Security Options',
    'Wired Network (IEEE 802.3) Policies': 'Wired Network (IEEE 802.3) Policies', 'Network List Manager Policies': 'Network name, icon and location group policies.',
    'Wireless Network (IEEE 802.11) Policies': 'Wireless Network (IEEE 802.11) Policies', 'Public Key Policies': 'Public Key Policies', 'Software Restriction Policies': 'Software Restriction Policies',
    'Application Control Policies': 'Application Control Policies', 'IP Security Policies on Active Directory (MOCHI.LOCAL)': 'Internet Protocol Security (IPsec) Administration. Manage IPsec policies for secure communication with other computers.',
  };
  let TREE = null;
  function gpTree() {
    if (TREE) return TREE;
    const X = window.SEC, T = new Map();
    const add = p => { for (let i = 1; i <= p.length; i++) { const k = p.slice(0, i).join('\t'); if (!T.has(k)) { T.set(k, { path: p.slice(0, i), kids: [] }); if (i > 1) T.get(p.slice(0, i - 1).join('\t')).kids.push(k); } } };
    [CC, UC].forEach(s => { add([s, 'Policies', 'Software Settings']); add([s, 'Policies', 'Windows Settings']); add([s, 'Policies', AT]); add([s, 'Preferences']); });
    X.GP.forEach(g => add(g.path)); X.GP_FOLDERS.forEach(add); EXTRA_FOLDERS.forEach(add);
    // User Configuration > Windows Settings has its own order in the real editor
    const UC_WS = ['Scripts (Logon/Logoff)', SS, 'Folder Redirection', 'Policy-based QoS', 'Deployed Printers'];
    for (const n of T.values()) {
      if (n.path[1] === 'Preferences') continue; // preference items keep the real (not alphabetical) order
      const adm = n.path.includes(AT), list = n.path[0] === UC && n.path[n.path.length - 1] === 'Windows Settings' ? UC_WS : ORDER;
      const rank = nm => { const i = list.indexOf(nm); return i < 0 ? 999 : i; };
      n.kids.sort((a, b) => {
        const na = T.get(a).path.slice(-1)[0], nb = T.get(b).path.slice(-1)[0];
        if (adm) { if (na === 'All Settings') return 1; if (nb === 'All Settings') return -1; return na.localeCompare(nb); }
        return rank(na) - rank(nb) || 0;
      });
    }
    TREE = T;
    return T;
  }

  function mountGPME(root, ctx) {
    const X = window.SEC;
    const w = () => ctx.world();
    const T = gpTree();
    const HOST = 'DC01.' + window.AD.DOMAIN.toUpperCase();
    const E = { id: null, at: '#root', open: new Set(['#root', 'p:' + CC, 'p:' + UC]), back: [], fwd: [], sel: null, view: 'Extended', tree: true, treeW: 320, pane: 'tree', last: '' };
    root.innerHTML = `<div class="mmc gpm gpm-e" tabindex="-1">
      <div class="mmc-menubar" role="menubar">${menubarHTML([['file', 'File'], ['action', 'Action'], ['view', 'View'], ['help', 'Help']])}</div>
      <div class="mmc-tools" role="toolbar">${toolbarHTML([['back', 'Back'], ['fwd', 'Forward'], '|', ['up', 'Up one level'], ['tree', 'Show/Hide Console Tree'], '|', ['props', 'Properties'], ['refresh', 'Refresh'], ['export', 'Export List'], '|', ['help', 'Help'], '|', ['filter', 'Filter Options']])}</div>
      <div class="mmc-main">
        <div class="mmc-tree" tabindex="0" role="tree" aria-label="Console tree"></div>
        <div class="mmc-split" aria-hidden="true"></div>
        <div class="mmc-res"></div>
      </div>
      <div class="mmc-status"><span></span></div>
    </div>`;
    const $ = s => root.querySelector(s);
    const mmc = $('.mmc'), treeEl = $('.mmc-tree'), res = $('.mmc-res');
    const K = makeKit({ root, ctx, title: 'Group Policy Management Editor', barKeys: ['file', 'action', 'view', 'help'], barItems, focusBack });
    function focusBack() { const lv = E.pane === 'list' && res.querySelector('.gpm-lv'); (lv || treeEl).focus({ preventScroll: true }); }
    const gx = () => E.id && w() && w().gpo ? X.gpo(w(), E.id) : null;
    const nodeOf = k => k && k.startsWith('p:') ? T.get(k.slice(2)) || null : null;
    const last = k => { const n = nodeOf(k); return n ? n.path[n.path.length - 1] : ''; };
    function kidsOf(k) { if (k === '#root') return ['p:' + CC, 'p:' + UC]; const n = nodeOf(k); return n ? n.kids.map(x => 'p:' + x) : []; }
    function parentOf(k) { if (k === '#root') return null; const n = nodeOf(k); if (!n) return null; return n.path.length === 1 ? '#root' : 'p:' + n.path.slice(0, -1).join('\t'); }
    function nodeName(k) {
      if (k === '#root') { const x = gx(); return `${x ? x.name : ''} [${HOST}] Policy`; }
      const nm = last(k);
      return nm === AT ? AT + ': Policy definitions (ADMX files) retrieved from the local computer.' : nm;
    }
    function nodeIcon(k) {
      if (k === '#root') return svg(GPO_IN);
      const n = nodeOf(k), nm = last(k);
      if (n && n.path.length === 1) return svg(nm === CC ? C_IN : U_IN);
      if (nm === SS) return svg(SECSET_IN);
      if (nm === 'All Settings') return svg(SETTING_IN);
      return svg(FOLDER);
    }
    function kindOf(k) {
      const n = nodeOf(k); if (!n) return 'list';
      const p = n.path;
      if (p.includes(AT)) return 'adm';
      if (p.includes(SS) && p[p.length - 1] !== SS && !n.kids.length) return 'sec';
      if (p[1] === 'Preferences' && !n.kids.length) return 'pref';
      return 'list';
    }
    function settingsIn(k) {
      const n = nodeOf(k); if (!n) return [];
      const p = n.path;
      if (p[p.length - 1] === 'All Settings' && p.includes(AT)) return X.GP.filter(g => g.kind === 'adm' && g.path[0] === p[0]).sort(byName);
      const key = p.join('\t');
      return X.GP.filter(g => g.path.join('\t') === key).sort(byName);
    }
    function reveal(k) { let p = parentOf(k); while (p) { E.open.add(p); p = parentOf(p); } }
    function isBelow(k, top) { let p = parentOf(k); while (p) { if (p === top) return true; p = parentOf(p); } return false; }
    function viewed() { if (!gx()) return; const kd = kindOf(E.at); if (kd === 'sec' || kd === 'adm') X.read(w(), 'gpo:view', 'gui'); }

    // ---------- the details pane ----------
    function genericHTML() {
      const n = nodeOf(E.at), underSS = !!n && n.path.includes(SS);
      const rows = kidsOf(E.at).map(k => ({ key: 'f:' + k, cells: [nameCell(nodeIcon(k), nodeName(k))].concat(underSS ? [esc(DESC[last(k)] || '')] : []) }));
      return lvHTML('', underSS ? [['Name', 260], ['Description', 320]] : [['Name', 420]], rows, E.sel);
    }
    function secHTML() {
      const x = gx();
      const rows = settingsIn(E.at).map(g => ({ key: 's:' + g.key, cells: [nameCell(svg(POLICY_IN), g.name), esc(fmtSec(g, x.settings[g.key]))] }));
      return lvHTML('', [['Policy', -200], ['Policy Setting', 170]], rows, E.sel);
    }
    function descHTML() {
      const g = E.sel && E.sel.startsWith('s:') ? X.gpDef(E.sel.slice(2)) : null;
      if (!g) return '<p class="gpm-dsel">Select an item to view its description.</p>';
      return `<p class="gpm-dnm">${esc(g.name)}</p><p><a class="gpm-elink" data-edit="${esc(g.key)}" href="#"><i class="ic">${svg(SETTING_IN)}</i><span>Edit policy setting</span></a></p><p>Requirements:<br>${esc(supported(g))}</p><p>Description:<br>${paras(g.explain)}</p>`;
    }
    function admHTML() {
      const x = gx(), all = last(E.at) === 'All Settings';
      const folders = all ? [] : kidsOf(E.at), defs = settingsIn(E.at);
      const cols = [['Setting', all ? 380 : -180], ['State', 100], ['Comment', 70]].concat(all ? [['Path', 280]] : []);
      const rows = folders.map(k => ({ key: 'f:' + k, cells: [nameCell(nodeIcon(k), nodeName(k)), '', ''].concat(all ? [''] : []) }))
        .concat(defs.map(g => { const v = x.settings[g.key]; return { key: 's:' + g.key, cells: [nameCell(svg(SETTING_IN), g.name), esc(admState(v)), v && v.comment ? 'Yes' : 'No'].concat(all ? [esc('\\' + g.path.slice(3).join('\\'))] : []) }; }));
      const ext = E.view === 'Extended';
      return `<div class="gpm-ext">${ext ? `<div class="gpm-ehd"><i class="ic">${nodeIcon(E.at)}</i><span>${esc(nodeName(E.at))}</span></div>` : ''}
        <div class="gpm-ebody">${ext ? `<div class="gpm-edesc">${descHTML()}</div>` : ''}${lvHTML('', cols, rows, E.sel)}</div>
        <div class="gpm-btabs" role="tablist">${['Extended', 'Standard'].map(v => `<button class="gpm-btab${E.view === v ? ' on' : ''}" role="tab" aria-selected="${E.view === v}" data-view="${v}">${v}</button>`).join('')}</div></div>`;
    }
    const prefHTML = () => lvHTML('', [['Name', 220], ['Order', 60], ['Action', 90], ['Path', 240]], [], null);
    const errHTML = () => `<div class="gpm-sc gpm-err"><p>Failed to open the Group Policy Object. You may not have appropriate rights.</p><p>Details:<br>The system cannot find the path specified.</p></div>`;
    function renderRes() {
      const x = gx(), kd = x ? kindOf(E.at) : 'err', sig = E.at + '|' + E.view + '|' + E.id;
      const old = res.querySelector('.gpm-lv, .gpm-sc'), keep = sig === E.last && old ? [old.scrollTop, old.scrollLeft] : null;
      const focused = res.contains(document.activeElement);
      res.innerHTML = kd === 'err' ? errHTML() : kd === 'adm' ? admHTML() : kd === 'sec' ? secHTML() : kd === 'pref' ? prefHTML() : genericHTML();
      E.last = sig;
      if (keep) { const s2 = res.querySelector('.gpm-lv, .gpm-sc'); if (s2) { s2.scrollTop = keep[0]; s2.scrollLeft = keep[1]; } }
      if (focused) { const lv = res.querySelector('.gpm-lv'); if (lv) lv.focus({ preventScroll: true }); }
      const n = kd === 'adm' || kd === 'sec' ? settingsIn(E.at).length : -1;
      $('.mmc-status span').textContent = n >= 0 ? `${n} setting(s)` : '';
      tools();
    }
    function render() {
      if (!w()) return;
      if (E.at !== '#root' && !nodeOf(E.at)) E.at = '#root';
      const x = gx();
      $('.mmc-main').classList.toggle('notree', !E.tree);
      treeEl.style.width = E.treeW + 'px';
      const ts = treeEl.scrollTop;
      treeEl.innerHTML = x ? treeHTML('#root', kidsOf, k => ({ name: nodeName(k), icon: nodeIcon(k) }), k => E.open.has(k), E.at) : '';
      treeEl.scrollTop = ts;
      renderRes();
    }
    function go(k, opt) {
      opt = opt || {};
      if (k !== '#root' && !nodeOf(k)) return;
      const moved = k !== E.at;
      if (moved && opt.hist !== false) { E.back.push(E.at); if (E.back.length > 50) E.back.shift(); E.fwd = []; }
      E.at = k; if (moved) E.sel = null;
      reveal(k); render(); viewed();
    }
    function toggle(k) {
      if (E.open.has(k)) { E.open.delete(k); if (isBelow(E.at, k)) { go(k); return; } }
      else E.open.add(k);
      render();
    }
    function refresh() { render(); viewed(); }
    function help() { if (ctx.help) ctx.help('gpo'); }
    const me = { render: () => render() };
    LIVE.add(me);
    function changed() { if (ctx.changed) ctx.changed(); render(); LIVE.forEach(i => { if (i !== me) i.render(); }); }
    function selectRow(k) {
      E.sel = k;
      res.querySelectorAll('.gpm-lv tbody tr').forEach(tr => tr.classList.toggle('sel', dec(tr.dataset.k) === k));
      const d = res.querySelector('.gpm-edesc'); if (d) d.innerHTML = descHTML();
      tools();
    }
    function openRow(k) {
      if (!k) return;
      if (k.startsWith('f:')) go(k.slice(2));
      else if (k.startsWith('s:')) openSetting(k.slice(2));
    }
    function tools() {
      const st = { back: E.back.length > 0, fwd: E.fwd.length > 0, up: !!parentOf(E.at), tree: true, props: !!(E.sel && E.sel.startsWith('s:')), refresh: true, export: false, help: true, filter: false };
      root.querySelectorAll('.mmc-tools [data-t]').forEach(b => { b.disabled = !st[b.dataset.t]; });
    }

    // ---------- menus ----------
    const viewItems = () => [{ label: 'Add/Remove Columns...', dis: true }, SEP, { label: 'Large Icons', dis: true }, { label: 'Small Icons', dis: true }, { label: 'List', dis: true }, { label: 'Detail', radio: true }, SEP, { label: 'Customize...', dis: true }];
    function barItems(key) {
      if (key === 'file') return [{ label: 'Options...', dis: true }, SEP, { label: 'Exit', fn: () => { K.closeAll(); if (ctx.close) ctx.close(); } }];
      if (key === 'action') return E.pane === 'list' && E.sel ? rowMenu(E.sel) : nodeMenu(E.at);
      if (key === 'view') return viewItems();
      return [{ label: 'Help Topics', fn: help }, SEP, { label: 'About Microsoft Management Console...', fn: about }];
    }
    function about() {
      K.dialog({
        title: 'About Group Policy Management Editor', width: 420, cls: 'xabout', buttons: [['ok', 'OK', { def: true }]],
        body: `<div class="xmsg-m"><i class="xmsg-i">${svg(GPO_IN)}</i><div class="xmsg-tx"><p><b>Group Policy Management Editor</b></p><p>A practice copy of the Group Policy Management Editor for Mochi Help Desk. It looks and works like the editor on Windows Server 2025, but the GPOs only exist in your browser.</p></div></div>`,
      });
    }
    function nodeMenu(k) {
      const VIEW = { label: 'View', sub: viewItems() }, NW = { label: 'New Window from Here', dis: true }, EXP = { label: 'Export List...', dis: true }, HELP = { label: 'Help', fn: help };
      if (k === '#root') return [VIEW, NW, SEP, { label: 'Properties', dis: true }, SEP, HELP];
      if (kindOf(k) === 'adm') return [{ label: 'Filter On', dis: true }, { label: 'Filter Options...', dis: true }, { label: 'Re-Apply Filter', dis: true }, SEP, { label: 'All Tasks', dis: true }, SEP, VIEW, NW, SEP, EXP, SEP, HELP];
      return [VIEW, NW, SEP, EXP, SEP, HELP];
    }
    function rowMenu(k) {
      if (!k) return nodeMenu(E.at);
      if (k.startsWith('f:')) return [{ label: 'Open', fn: () => go(k.slice(2)) }, SEP].concat(nodeMenu(k.slice(2)));
      const g = X.gpDef(k.slice(2)); if (!g) return [];
      if (g.kind === 'sec') return [{ label: 'Properties', fn: () => openSetting(g.key) }, SEP, { label: 'Help', fn: help }];
      return [{ label: 'Edit', fn: () => openSetting(g.key) }, SEP, { label: 'Filter On', dis: true }, { label: 'Filter Options...', dis: true }, { label: 'Re-Apply Filter', dis: true }, SEP, { label: 'All Tasks', dis: true }, SEP, { label: 'Help', fn: help }];
    }

    // ---------- the setting dialogs ----------
    function openSetting(key) {
      const g = X.gpDef(key); if (!g || !gx()) return;
      if (g.kind === 'sec') secDlg(g);
      else admDlg(g, settingsIn(E.at).map(s => s.key));
    }
    const lostGpo = d => K.errorBox('The Group Policy Object could not be found. It may have been deleted.', d);
    // Security Settings: "<setting> Properties" with the Security Policy Setting and Explain tabs
    function secDlg(g) {
      const ex = K.find(d => d.secKey === g.key && d.gid === E.id); if (ex) { K.raise(ex); return; }
      const gid = E.id, x0 = X.gpo(w(), gid); if (!x0) return;
      const v = x0.settings[g.key], defined = v !== undefined && v !== null;
      const vt = g.vtype || 'num', min = g.min != null ? g.min : 0, max = g.max != null ? g.max : 999999, rn = 'sp_b' + (++uid);
      const dv = defined ? v : DEFAULT[g.key] !== undefined ? DEFAULT[g.key] : vt === 'num' ? min : vt === 'bool' ? false : '';
      const prompt = PROMPT[g.key] || g.name + ':';
      const sp = spinHTML('sp_val', dv, min, max, !defined), unit = `<span class="xl">${esc(g.unit || '')}</span>`;
      const ctl = vt === 'num' ? (prompt.endsWith(':') ? `${lbl(prompt)}<div class="xrow">${sp}${unit}</div>` : `<div class="xrow">${lbl(prompt)}${sp}${unit}</div>`)
        : vt === 'bool' ? rb(rn, 'sp_en', 'Enabled', dv === true, defined ? '' : 'disabled') + rb(rn, 'sp_di', 'Disabled', dv !== true, defined ? '' : 'disabled')
          : tb('sp_txt', dv, defined ? '' : 'disabled');
      const p1 = `<div class="xhead"><i class="ic big">${svg(POLICY_IN)}</i><span>${esc(g.name)}</span></div><div class="xsp"></div>${ck('sp_def', 'Define this policy setting' + (vt === 'num' ? '' : ':'), defined)}<div class="ind gpm-spv${defined ? '' : ' off'}">${ctl}</div>`;
      const p2 = `<div class="gpm-exp" tabindex="0"><b>${esc(g.name)}</b><br><br>${paras(g.explain)}</div>`;
      let dirty = false;
      const d = K.dialog({
        title: g.name + ' Properties', cls: 'gpm-dlg gpm-secdlg', modal: false, help: true, width: 410,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }]],
        body: `${K.tabsHTML([['Security Policy Setting', 'Explain']])}<div class="xpanel"><div class="xpg" data-pg="Security Policy Setting">${p1}</div><div class="xpg" data-pg="Explain" hidden>${p2}</div></div>`,
        onOpen: dd => K.tabs(dd, [['Security Policy Setting', 'Explain']], 'Security Policy Setting'),
        onButton: k => { if (k === 'apply') { save(); return false; } if (k === 'ok' && dirty && !save()) return false; },
      });
      d.secKey = g.key; d.gid = gid;
      const setDirty = b => { dirty = b; d.q('.xd-f [data-b=apply]').disabled = !b; };
      const sync = () => { const on = d.v('sp_def').checked; d.el.querySelectorAll('.gpm-spv input, .gpm-spv button').forEach(el => { el.disabled = !on; }); d.q('.gpm-spv').classList.toggle('off', !on); };
      d.el.addEventListener('input', e => { if (e.target.closest('.xpanel')) setDirty(true); });
      d.el.addEventListener('change', e => { if (e.target.id === 'sp_def') sync(); setDirty(true); });
      wireSpins(d.el, () => setDirty(true));
      function save() {
        const x = X.gpo(w(), gid); if (!x) { lostGpo(d); return false; }
        const on = d.v('sp_def').checked; let val;
        if (on) {
          if (vt === 'num') {
            const s = d.v('sp_val').value.trim(), n = Number(s);
            if (!/^\d+$/.test(s) || n < min || n > max) { K.errorBox(`The value must be between ${min} and ${max}.`, d); return false; }
            val = n;
          } else if (vt === 'bool') val = d.v('sp_en').checked;
          else val = d.v('sp_txt').value;
        }
        if (!K.attempt(() => X.gpSet(w(), x, g.key, on ? val : undefined, 'gui'), d)) return false;
        setDirty(false); changed();
        return true;
      }
    }
    // Administrative Templates: the big policy dialog (Not Configured / Enabled / Disabled, Comment, Options, Help)
    function admDlg(g, keys) {
      const ex = K.find(d => d.atKey === g.key && d.gid === E.id); if (ex) { K.raise(ex); return; }
      if (!keys.includes(g.key)) keys = [g.key];
      const gid = E.id, rn = 'at_st' + (++uid);
      let cur = g, dirty = false;
      const d = K.dialog({
        title: g.name, cls: 'gpm-dlg gpm-atdlg', modal: false, width: 700,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }]],
        body: `<div class="gpm-at">
          <div class="gpm-at-top"><i class="ic">${svg(SETTING_IN)}</i><span class="gpm-at-nm"></span><span class="gpm-at-nav"><button class="xb" data-b="prev">Previous Setting</button><button class="xb" data-b="next">Next Setting</button></span></div>
          <div class="xhr"></div>
          <div class="gpm-at-mid">
            <div class="gpm-at-rad">${rb(rn, 'at_nc', 'Not Configured', false, 'value="Not Configured"')}${rb(rn, 'at_en', 'Enabled', false, 'value="Enabled"')}${rb(rn, 'at_di', 'Disabled', false, 'value="Disabled"')}</div>
            <span class="xl gpm-at-l">Comment:</span><textarea class="xt" id="at_cmt" rows="4" spellcheck="false" aria-label="Comment"></textarea>
            <span class="xl gpm-at-l">Supported on:</span><textarea class="xt" id="at_sup" rows="2" readonly tabindex="-1" aria-label="Supported on"></textarea>
          </div>
          <div class="gpm-at-low"><span class="xl gpm-at-ol">Options:</span><div class="gpm-at-opts" id="at_opts"></div><span class="xl gpm-at-hl">Help:</span><div class="gpm-at-help" id="at_help" tabindex="0"></div></div>
        </div>`,
        onButton: k => {
          if (k === 'prev' || k === 'next') {
            const i = keys.indexOf(cur.key) + (k === 'next' ? 1 : -1);
            if (i >= 0 && i < keys.length && (!dirty || save())) load(X.gpDef(keys[i]));
            return false;
          }
          if (k === 'apply') { save(); return false; }
          if (k === 'ok' && dirty && !save()) return false;
        },
      });
      d.gid = gid;
      const setDirty = b => { dirty = b; d.q('.xd-f [data-b=apply]').disabled = !b; };
      const state = () => { const r = d.el.querySelector(`input[name="${rn}"]:checked`); return r ? r.value : 'Not Configured'; };
      const syncOpts = () => { const on = state() === 'Enabled', box = d.v('at_opts'); box.querySelectorAll('input, select, button').forEach(el => { el.disabled = !on; }); box.classList.toggle('off', !on); };
      function optsHTML(def, v) {
        return (def.opts || []).map(o => {
          const val = optVal(o, v), id = 'ato_' + o.k;
          if (o.choices) return `<div class="gpm-ao">${lbl(o.label)}<select class="xs" id="${id}" aria-label="${esc(o.label)}">${o.choices.map(c => `<option${c === val ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>`;
          if (o.type === 'number') return `<div class="gpm-ao">${lbl(o.label)}<div class="xrow">${o.k === 'seconds' ? lbl('Seconds:') : ''}${spinHTML(id, val, o.min != null ? o.min : 0, o.max != null ? o.max : 999999)}</div></div>`;
          return `<div class="gpm-ao">${lbl(o.label)}${tb(id, val)}</div>`;
        }).join('');
      }
      function load(def) {
        cur = def; d.atKey = def.key;
        const x = X.gpo(w(), gid), v = x ? x.settings[def.key] : undefined, st = v ? v.state : 'Not Configured';
        d.q('.xd-tt').textContent = def.name; d.el.setAttribute('aria-label', def.name);
        d.q('.gpm-at-nm').textContent = def.name;
        d.v('at_nc').checked = st === 'Not Configured'; d.v('at_en').checked = st === 'Enabled'; d.v('at_di').checked = st === 'Disabled';
        d.v('at_cmt').value = v && v.comment ? v.comment : '';
        d.v('at_sup').value = supported(def);
        d.v('at_help').innerHTML = paras(def.explain);
        d.v('at_opts').innerHTML = optsHTML(def, v);
        const i = keys.indexOf(def.key);
        d.q('[data-b=prev]').disabled = i <= 0; d.q('[data-b=next]').disabled = i >= keys.length - 1;
        syncOpts(); setDirty(false);
      }
      function save() {
        const x = X.gpo(w(), gid); if (!x) { lostGpo(d); return false; }
        const st = state();
        let val;
        if (st !== 'Not Configured') {
          val = { state: st };
          if (st === 'Enabled' && cur.opts && cur.opts.length) {
            val.opts = {};
            for (const o of cur.opts) {
              const el = d.v('ato_' + o.k); if (!el) continue;
              if (o.type === 'number') { const n = parseInt(el.value, 10); val.opts[o.k] = clamp(isNaN(n) ? o.def : n, o.min != null ? o.min : 0, o.max != null ? o.max : 999999); }
              else val.opts[o.k] = el.value;
            }
          }
          const c = d.v('at_cmt').value.trim(); if (c) val.comment = c;
        }
        if (!K.attempt(() => X.gpSet(w(), x, cur.key, val, 'gui'), d)) return false;
        setDirty(false); changed();
        return true;
      }
      d.el.addEventListener('input', e => { if (e.target.closest('.gpm-at')) setDirty(true); });
      d.el.addEventListener('change', e => { if (e.target.name === rn) syncOpts(); setDirty(true); });
      wireSpins(d.el, () => setDirty(true));
      load(g);
    }

    // ---------- mouse and keyboard ----------
    wireTree(treeEl, {
      cur: () => E.at, go, toggle, kidsOf, isOpen: k => E.open.has(k), parent: parentOf,
      menu: (k, x, y) => K.openMenu(nodeMenu(k), x, y),
      focus: () => { E.pane = 'tree'; tools(); },
    });
    wireLV(res, { sel: () => E.sel, select: selectRow, open: openRow, menu: (k, x, y) => K.openMenu(rowMenu(k), x, y) });
    res.addEventListener('focusin', e => { if (e.target.closest('.gpm-lv')) { E.pane = 'list'; tools(); } });
    res.addEventListener('click', e => {
      const a = e.target.closest('[data-edit]'); if (a) { e.preventDefault(); openSetting(a.dataset.edit); return; }
      const v = e.target.closest('[data-view]'); if (v) { E.view = v.dataset.view; renderRes(); }
    });
    root.querySelector('.mmc-tools').addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b || b.disabled) return;
      switch (b.dataset.t) {
        case 'back': if (E.back.length) { E.fwd.push(E.at); go(E.back.pop(), { hist: false }); } break;
        case 'fwd': if (E.fwd.length) { E.back.push(E.at); go(E.fwd.pop(), { hist: false }); } break;
        case 'up': { const p = parentOf(E.at); if (p) go(p); break; }
        case 'tree': E.tree = !E.tree; render(); break;
        case 'props': if (E.sel && E.sel.startsWith('s:')) openSetting(E.sel.slice(2)); break;
        case 'refresh': refresh(); break;
        case 'help': help(); break;
      }
    });
    wireSplit(root, mmc, treeEl, () => E.treeW, v => { E.treeW = v; });
    mmc.addEventListener('keydown', e => { if (e.key === 'F5') { e.preventDefault(); refresh(); } });

    function target(arg) {
      const W = w(), x = arg && W && W.gpo ? X.gpo(W, arg) : null, id = x ? x.id : arg || E.id || X.DDP_ID;
      if (id !== E.id) {
        K.closeAll();
        Object.assign(E, { id, at: '#root', open: new Set(['#root', 'p:' + CC, 'p:' + UC]), back: [], fwd: [], sel: null, last: '' });
      }
      render();
    }
    render();
    return { render: () => render(), closeDialogs: () => K.closeAll(), busy: () => K.busy(), onOpen: arg => target(arg) };
  }

  window.APPS_EXTRA.gpmc = {
    title: 'Group Policy Management', short: 'Group Policy Management', icon: APP_GPMC, size: [0.86, 0.86], kind: 'System',
    keywords: ['group policy management', 'group policy', 'gpmc', 'gpmc.msc', 'gpo', 'gpos', 'policy'], desktop: true,
    mount: (el, ctx) => mountGPMC(el, ctx),
  };
  window.APPS_EXTRA.gpme = {
    title: 'Group Policy Management Editor', short: 'Group Policy Management Editor', icon: APP_GPME, size: [0.8, 0.84], kind: 'System',
    keywords: ['group policy management editor', 'gpme', 'gpme.msc'], desktop: false, hidden: true,
    mount: (el, ctx) => mountGPME(el, ctx),
  };
})();
