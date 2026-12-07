// vuln.js: Vulnerability Scanner on DC01 (unlocked by CompTIA Security+, CySA+ or PenTest+; web checks need PenTest+).
// The screen for TOOLS' scanner (js/tools.js). It only finds and explains problems: fixes happen in the real tools.
// It refuses any target outside 10.0.0.0/24 (the rules of engagement), and never logs in to anything with passwords it finds.
// onOpen(arg): 'new' | 'results' | 'hosts' | 'history' | 'scope'.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M24 4l17 6v12c0 11-7.4 19-17 22C14.4 41 7 33 7 22V10z" fill="#3a3f8f"/><path d="M24 4l17 6v12c0 11-7.4 19-17 22z" fill="#2c3070"/>
    <circle cx="22" cy="22" r="8" fill="none" stroke="#fff" stroke-width="3"/><path d="M28 28l6.5 6.5" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><circle cx="22" cy="22" r="3" fill="#ffb347"/></svg>`;
  const T = () => window.TOOLS;
  const SEVCLS = { Critical: 'crit', High: 'high', Medium: 'med', Low: 'low', Info: 'info' };
  const KIND = { dc: 'Domain controller', desktop: 'Windows PC', laptop: 'Windows laptop', printer: 'Printer', router: 'Router', cam: 'Camera (unknown)' };
  const hasPerk = k => !!(window.PERKS && window.PERKS(k));
  const tm = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const PHASES = [['Finding hosts (ping sweep)', 0], ['Checking open ports', 0], ['Checking services and versions', 0], ['Signing in to DC01 to read settings', 'cred'], ['Looking at web pages', 'web'], ['Writing the report', 0]];

  function mount(el, ctx) {
    const S = { page: 'new', scanId: null, sel: null, running: false, phase: '', pct: 0, err: null, targets: '10.0.0.0/24', cred: true, web: false };
    el.innerHTML = `<div class="vs" tabindex="-1">
      <header class="vs-top"><span class="vs-logo">${ICON}</span><div class="vs-ttl"><b>Vulnerability Scanner</b><small>Mochi Co. network · 10.0.0.0/24 only</small></div><span class="vs-sp"></span><span class="vs-lic"></span></header>
      <div class="vs-body"><nav class="vs-nav">${[['new', 'New scan'], ['results', 'Results'], ['hosts', 'Hosts'], ['history', 'History'], ['scope', 'Scope rules']].map(([k, l]) => `<button data-page="${k}">${l}</button>`).join('')}</nav><main class="vs-main"></main></div>
      <div class="vs-lock" hidden><div class="vs-lockcard">${ICON}<h2>Vulnerability Scanner is locked</h2><p>Earn <b>CompTIA Security+</b>, <b>CySA+</b> or <b>PenTest+</b> at Byte Mart (the vending machine in the break room) to unlock it.</p><p class="vs-dim">A vulnerability scanner checks your own network for known weaknesses, so you can fix them before someone else finds them.</p></div></div>
    </div>`;
    const root = el.querySelector('.vs'), main = root.querySelector('.vs-main');
    const W = () => { const w = ctx.world(); if (w) T().ensure(w); return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const scans = () => W().vuln.scans;
    const cur = () => { const l = scans(); return l.find(s => s.id === S.scanId) || l[l.length - 1] || null; };
    const sevPill = s => `<span class="vs-sev ${SEVCLS[s]}">${s}</span>`;
    const opts = s => [s.cred ? 'credentialed' : 'not credentialed', s.web ? 'web checks' : ''].filter(Boolean).join(' · ');

    // ---------- pages ----------
    function newHTML() {
      const web = hasPerk('web');
      if (!web) S.web = false;
      const err = S.err ? (S.err.error === 'scope'
        ? `<div class="vs-err"><b>Out of scope: ${esc(S.err.out.join(', '))}</b><p>The rules of engagement only allow <b>10.0.0.0/24</b>, the Mochi Co. office network. Scanning anyone else's network or website without their written permission is against the law, even "just to look". Nothing was scanned.</p></div>`
        : `<div class="vs-err"><b>Couldn't read: ${esc(S.err.bad.join(', '))}</b><p>Try <code>10.0.0.0/24</code>, <code>10.0.0.10</code>, <code>10.0.0.31-40</code> or a computer name like <code>dc01</code>.</p></div>`) : '';
      if (S.running) return `<section class="vs-card"><h2>Scanning ${esc(S.targets)}</h2><div class="vs-prog"><i style="width:${S.pct}%"></i></div><p class="vs-phase">${esc(S.phase)}...</p><p class="vs-dim">The scanner only looks. It doesn't change anything or log in with anyone's password.</p></section>`;
      return `<section class="vs-card"><h2>New scan</h2>
        <label class="vs-lbl" for="vs-tg">Targets</label><input id="vs-tg" class="vs-in" data-targets value="${esc(S.targets)}" spellcheck="false" autocomplete="off">
        <p class="vs-chips">Examples: ${['10.0.0.0/24', 'dc01', '10.0.0.10', '10.0.0.31-40'].map(x => `<button data-ex="${x}">${x}</button>`).join('')}</p>
        <label class="vs-chk"><input type="checkbox" data-cred ${S.cred ? 'checked' : ''}><span><b>Credentialed checks</b><br><small>Signs in to DC01 with the scanner's own read-only account to read Group Policy, the password policy and admin groups. Finds much more. Needs 10.0.0.10 (DC01) in the targets.</small></span></label>
        <label class="vs-chk${web ? '' : ' off'}"><input type="checkbox" data-web ${S.web ? 'checked' : ''} ${web ? '' : 'disabled'}><span><b>Web app checks</b>${web ? '' : ' <em class="vs-need">Needs CompTIA PenTest+</em>'}<br><small>Reads what each web server shows: open folders, admin pages without passwords. It only reads pages. It never guesses passwords or downloads files that might hold them.</small></span></label>
        ${err}<div class="vs-row"><button class="vs-go" data-start>Start scan</button><span class="vs-dim">Only scan networks you're allowed to. Ours: <a href="#" data-page="scope">see the scope rules</a>.</span></div></section>`;
    }
    function resultsHTML() {
      const s = cur();
      if (!s) return `<div class="vs-empty"><p>No scans yet.</p><button class="vs-go" data-page="new">Start a scan</button></div>`;
      const c = T().counts(s), sel = s.findings.find(f => f.id === S.sel);
      const tiles = T().SEVS.map(k => `<div class="vs-tile ${SEVCLS[k]}"><b>${c[k]}</b><span>${k}</span></div>`).join('');
      const fixed = s.fixed.length ? `<div class="vs-fixed"><b>Fixed since the last scan (${s.fixed.length})</b><ul>${s.fixed.map(f => `<li>${sevPill(f.sev)} ${esc(f.title)}${f.host ? ` <small>(${esc(f.host)})</small>` : ''}</li>`).join('')}</ul></div>` : '';
      const rows = s.findings.map(f => `<tr data-f="${esc(f.id)}" class="${S.sel === f.id ? 'sel' : ''}"><td>${sevPill(f.sev)}</td><td class="vs-num">${f.cvss ? f.cvss.toFixed(1) : '-'}</td><td><b>${esc(f.title)}</b>${f.isNew ? ' <span class="vs-new">New</span>' : ''}</td><td>${esc(f.host || '')}${f.ip ? `<br><small class="vs-mono">${esc(f.ip)}</small>` : ''}</td></tr>`).join('');
      return `<div class="vs-rhead"><div><h2>Scan #${s.id}: ${esc(s.targets)}</h2><p class="vs-dim">${tm(s.t)} · ${s.hosts.length} host${s.hosts.length === 1 ? '' : 's'} · ${opts(s)}</p></div><button class="vs-btn" data-page="new">New scan</button></div>
        <div class="vs-tiles">${tiles}</div>${fixed}
        <div class="vs-split"><div class="vs-tblwrap"><table class="vs-tbl"><thead><tr><th>Severity</th><th>CVSS</th><th>Finding</th><th>Host</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="vs-dim">Nothing found. Nice and clean.</td></tr>'}</tbody></table></div>
        ${sel ? detailHTML(sel) : `<aside class="vs-det vs-dim"><p>Click a finding to see what it means and how to fix it.</p><p>CVSS is a 0 to 10 score for how bad a weakness is. 9 and up is Critical: fix it today.</p></aside>`}</div>`;
    }
    function detailHTML(f) {
      const c = T().checkByKey(f.key);
      const open = c && c.tool && c.tool !== 'winsec' ? `<button class="vs-go" data-tool="${c.tool}">Open ${esc(c.toolName)}</button>` : '';
      return `<aside class="vs-det"><h3>${sevPill(f.sev)} ${esc(f.title)}</h3>
        <dl><dt>Host</dt><dd>${esc(f.host || '-')}${f.ip ? ` (${esc(f.ip)})` : ''}</dd><dt>CVSS</dt><dd>${f.cvss ? f.cvss.toFixed(1) : '0 (information only)'}</dd><dt>Evidence</dt><dd class="vs-mono">${esc(f.detail)}</dd></dl>
        ${c ? `<h4>What we found</h4><p>${esc(c.what)}</p><h4>Why it matters</h4><p>${esc(c.why)}</p><h4>How to fix it</h4><p>${esc(c.fix)}</p>` : ''}
        ${f.sev === 'Critical' ? '<p class="vs-warn">Critical: tell Kiwi right away. Don\'t wait for the report.</p>' : ''}
        ${c && c.tool === 'winsec' ? '<p class="vs-dim">Fix this one at that PC (it\'s a setting on the PC itself).</p>' : ''}${open}</aside>`;
    }
    function hostsHTML() {
      const s = cur();
      if (!s) return `<div class="vs-empty"><p>Run a scan to see what's on the network.</p><button class="vs-go" data-page="new">Start a scan</button></div>`;
      return `<h2>Hosts in scan #${s.id}</h2><div class="vs-tblwrap"><table class="vs-tbl"><thead><tr><th>IP address</th><th>Name</th><th>Type</th><th>Vendor</th><th>Open ports</th><th>Findings</th></tr></thead><tbody>${s.hosts.map(h => {
        const fs = s.findings.filter(f => f.ip === h.ip), worst = T().SEVS.find(k => fs.some(f => f.sev === k));
        return `<tr><td class="vs-mono">${esc(h.ip)}</td><td>${esc(h.name || '-')}</td><td>${esc(KIND[h.kind] || h.kind)}</td><td>${esc(h.vendor || '')}</td><td class="vs-mono">${h.ports.join(', ') || '-'}</td><td>${fs.length ? `${fs.length} ${sevPill(worst)}` : '<span class="vs-dim">none</span>'}</td></tr>`;
      }).join('')}</tbody></table></div><p class="vs-dim">Hosts that are isolated or turned off don't answer, so they don't show up.</p>`;
    }
    function historyHTML() {
      const l = scans().slice().reverse();
      if (!l.length) return `<div class="vs-empty"><p>No scans yet.</p><button class="vs-go" data-page="new">Start a scan</button></div>`;
      return `<h2>Scan history</h2><div class="vs-tblwrap"><table class="vs-tbl"><thead><tr><th>Scan</th><th>Time</th><th>Targets</th><th>Options</th><th>Findings</th></tr></thead><tbody>${l.map(s => {
        const c = T().counts(s);
        return `<tr data-scan="${s.id}"><td>#${s.id}</td><td>${tm(s.t)}</td><td class="vs-mono">${esc(s.targets)}</td><td>${opts(s)}</td><td class="vs-mini">${T().SEVS.filter(k => k !== 'Info').map(k => `<span class="vs-sev ${SEVCLS[k]}" title="${k}">${c[k]}</span>`).join('')}</td></tr>`;
      }).join('')}</tbody></table></div><p class="vs-dim">Click a scan to see its results. The scanner keeps the last 6.</p>`;
    }
    function scopeHTML() {
      return `<section class="vs-card vs-roe"><h2>Rules of engagement</h2><p class="vs-dim">Before anyone scans a network, the owner says in writing what's allowed. This is ours.</p>
        <ol>${T().SCOPE_TEXT.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        <p class="vs-sign">Approved: <b>Marsha</b>, owner of Mochi Co. · Scans run by: Mochi Co. IT</p></section>
        <section class="vs-card"><h3>Why the scanner is so strict</h3><p>Scanning or testing a network you don't own, without permission, is a crime in most countries, even if you don't break anything. Real security testers always get written permission first, and they stop at the edge of the scope.</p></section>`;
    }
    // ---------- scanning ----------
    function start() {
      const w = W(); if (!w || S.running) return;
      S.err = null; S.sel = null;
      const p = T().parseTargets(w, S.targets);
      if (p.out.length || p.bad.length || !p.ips.length) {
        S.err = T().vulnScan(w, { targets: S.targets, cred: S.cred, web: S.web }, 'vuln');
        if (ctx.changed) ctx.changed();
        render(); return;
      }
      const ph = PHASES.filter(x => !x[1] || (x[1] === 'cred' ? S.cred : S.web));
      S.running = true; let i = 0;
      const step = () => {
        if (!S.running) return;
        if (i < ph.length) { S.phase = ph[i][0]; S.pct = Math.round((i + 1) / (ph.length + 1) * 100); i++; render(); setTimeout(step, 380); return; }
        S.running = false;
        const r = T().vulnScan(W(), { targets: S.targets, cred: S.cred, web: S.web }, 'vuln');
        if (r.error) S.err = r; else { S.scanId = r.id; S.page = 'results'; const top = r.findings.find(f => f.sev !== 'Info'); S.sel = null; if (ctx.toast) ctx.toast(top ? `Scan done: ${r.findings.filter(f => f.sev !== 'Info').length} finding(s). Worst: ${top.sev}.` : 'Scan done: nothing found.'); }
        if (ctx.changed) ctx.changed();
        render();
      };
      step();
    }
    // ---------- render ----------
    function render() {
      const w = ctx.world(); if (!w) return;
      T().ensure(w);
      const on = isOn();
      root.querySelector('.vs-lock').hidden = on;
      root.querySelector('.vs-top').hidden = !on; root.querySelector('.vs-body').hidden = !on;
      if (!on) return;
      if (S.w !== w) { S.w = w; S.err = null; S.sel = null; S.scanId = null; } // a reset or a different ticket
      if (S.scanId && !scans().some(s => s.id === S.scanId)) { S.scanId = null; S.sel = null; }
      root.querySelector('.vs-lic').textContent = hasPerk('web') ? 'License: PenTest+ (with web checks)' : 'License: basic (no web checks)';
      root.querySelectorAll('.vs-nav [data-page]').forEach(b => b.classList.toggle('on', b.dataset.page === S.page));
      const focused = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-targets]') && root.contains(document.activeElement);
      const caret = focused ? document.activeElement.selectionStart : null;
      main.innerHTML = S.page === 'new' ? newHTML() : S.page === 'results' ? resultsHTML() : S.page === 'hosts' ? hostsHTML() : S.page === 'history' ? historyHTML() : scopeHTML();
      if (focused) { const i = main.querySelector('[data-targets]'); if (i) { i.focus(); try { i.setSelectionRange(caret, caret); } catch (e) { } } }
    }
    root.addEventListener('click', e => {
      const t = e.target;
      const pg = t.closest('[data-page]'); if (pg) { e.preventDefault(); S.page = pg.dataset.page; if (S.page !== 'new') S.err = null; render(); return; }
      const ex = t.closest('[data-ex]'); if (ex) { S.targets = ex.dataset.ex; S.err = null; render(); return; }
      if (t.closest('[data-start]')) return start();
      const tl = t.closest('[data-tool]'); if (tl) { ctx.open(tl.dataset.tool); return; }
      const sc = t.closest('tr[data-scan]'); if (sc) { S.scanId = +sc.dataset.scan; S.sel = null; S.page = 'results'; render(); return; }
      const fr = t.closest('tr[data-f]');
      if (fr) {
        S.sel = S.sel === fr.dataset.f ? null : fr.dataset.f;
        const f = S.sel && cur().findings.find(x => x.id === S.sel);
        if (f) { T().readFinding(W(), f.key, 'vuln'); if (ctx.changed) ctx.changed(); }
        render();
      }
    });
    root.addEventListener('input', e => { if (e.target.matches('[data-targets]')) { S.targets = e.target.value; } });
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-targets]')) { e.preventDefault(); start(); } });
    root.addEventListener('change', e => {
      const t = e.target;
      if (t.matches('[data-cred]')) { S.cred = t.checked; render(); }
      else if (t.matches('[data-web]')) { S.web = t.checked && hasPerk('web'); render(); }
    });
    render();
    return {
      render,
      closeDialogs() { },
      onOpen(arg) { if (arg && ['new', 'results', 'hosts', 'history', 'scope'].includes(arg)) S.page = arg; render(); root.focus({ preventScroll: true }); },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.vuln = {
    title: 'Vulnerability Scanner', short: 'Vuln Scanner', icon: ICON, size: [0.84, 0.86], kind: 'App',
    keywords: ['vulnerability', 'vuln', 'scanner', 'scan', 'nessus', 'openvas', 'cvss', 'cve', 'pentest', 'security+', 'findings', 'audit'],
    desktop: true, hidden: false, mount,
  };
})();
