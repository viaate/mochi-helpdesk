// apps/entra.js: the Microsoft Entra admin center in an Edge window (chapter 13, "Cloud kitchen").
// Users (overview, authentication methods, sign-in logs), Conditional Access (policies, the editor, What If),
// Enterprise applications (overview, properties, permissions), Consent and permissions, Sign-in logs and Audit logs.
// The data and every change live in window.ENTRA (js/entra.js). Opens at chapter 13 (game.js locks it until then).
// onOpen(arg): 'home' | 'users' | 'ca' | 'whatif' | 'apps' | 'consent' | 'signins' | 'audit' | 'user:<sam>' | 'app:<name>'.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const E = () => window.ENTRA;
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const when = t => { if (!t) return '-'; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}`; };
  const day = t => { if (!t) return '-'; const d = new Date(t); return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; };
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M24 4L5 27l19 17 19-17z" fill="#1d4f91"/><path d="M24 4L5 27l19 6z" fill="#50b8f5"/><path d="M24 4l19 23-19 6z" fill="#9fdcff"/>
    <path d="M5 27l19 17V33z" fill="#2a8ad8"/><path d="M43 27L24 44V33z" fill="#1667b8"/></svg>`;
  const I = (() => {
    const s = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    return {
      back: s('<path d="M11.5 5L6.5 10l5 5"/>'), fwd: s('<path d="M8.5 5l5 5-5 5"/>'), reload: s('<path d="M15.8 10a5.8 5.8 0 11-1.7-4.1M15.8 3.6v3.3h-3.3"/>'),
      lock: s('<rect x="5" y="9" width="10" height="7.5" rx="1.2"/><path d="M7 9V6.8a3 3 0 016 0V9"/>'),
      home: s('<path d="M3.5 8.6L10 3.5l6.5 5.1v7.4a.8.8 0 01-.8.8h-3.5v-5H7.8v5H4.3a.8.8 0 01-.8-.8z"/>'),
      user: s('<circle cx="10" cy="7" r="3.2"/><path d="M4 17c.6-3.3 3-5 6-5s5.4 1.7 6 5"/>'),
      shield: s('<path d="M10 2.5c2.1 1.5 4.3 2.2 6.5 2.3v4.5c0 3.9-2.6 6.4-6.5 8.2-3.9-1.8-6.5-4.3-6.5-8.2V4.8C5.7 4.7 7.9 4 10 2.5z"/><path d="M7.4 10l1.8 1.8 3.6-3.6"/>'),
      apps: s('<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>'),
      consent: s('<rect x="4" y="3" width="12" height="14" rx="1.5"/><path d="M7 8l2 2 4-4M7 13h6"/>'),
      log: s('<path d="M5 3.5h10v13H5z"/><path d="M7.5 7h5M7.5 10h5M7.5 13h3"/>'),
      audit: s('<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.5 1.8"/>'),
      plus: s('<path d="M10 4v12M4 10h12"/>'), trash: s('<path d="M4.5 6h11M8 6V4.5h4V6M6 6l.7 10h6.6L14 6"/>'), refresh: s('<path d="M15.8 10a5.8 5.8 0 11-1.7-4.1M15.8 3.6v3.3h-3.3"/>'),
      check: s('<path d="M5 10.5l3 3 7-7"/>'), warn: s('<path d="M10 3l7.5 13h-15z"/><path d="M10 8v3.5M10 14v.1"/>'), info: s('<circle cx="10" cy="10" r="7.5"/><path d="M10 9v5M10 6.3v.1"/>'),
      x: s('<path d="M5 5l10 10M15 5L5 15"/>'), badge: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.8l2.1 1.6 2.6-.2.8 2.5 2.2 1.4-.8 2.5.8 2.5-2.2 1.4-.8 2.5-2.6-.2L10 18.2l-2.1-1.6-2.6.2-.8-2.5-2.2-1.4.8-2.5-.8-2.5 2.2-1.4.8-2.5 2.6.2z" fill="#0f6cbd"/><path d="M6.8 10.2l2.2 2.2 4.4-4.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    };
  })();
  const NAV = [['home', 'home', 'Home'], ['Identity'], ['users', 'user', 'Users'], ['apps', 'apps', 'Enterprise applications'], ['consent', 'consent', 'Consent and permissions'], ['Protection'], ['ca', 'shield', 'Conditional Access'],
    ['Monitoring & health'], ['signins', 'log', 'Sign-in logs'], ['audit', 'audit', 'Audit logs']];
  const NAV_OF = { user: 'users', policy: 'ca', whatif: 'ca', app: 'apps' };
  const STATE_CLS = { enabled: 'on', disabled: 'off', enabledForReportingButNotEnforced: 'rep' };
  const SI_CLIENTS = ['Browser', 'Mobile Apps and Desktop clients', 'Exchange ActiveSync', 'IMAP4', 'POP3', 'Authenticated SMTP', 'Other clients'];

  function mount(el, ctx) {
    const S = { w: null, page: 'home', sam: null, utab: 'overview', pid: null, form: null, appId: null, atab: 'overview', appOn: null, uq: '', cons: null,
      si: { tab: 'inter', user: '', app: '', status: '', client: '', ip: '', sel: null }, au: { q: '', cat: '', sel: null }, wi: { sam: 'mwhiskers', ct: 'browser', res: null }, phone: null, dlg: null, hist: [] };
    el.innerHTML = `<div class="en" tabindex="-1">
      <div class="en-edge"><button data-back aria-label="Back">${I.back}</button><button tabindex="-1" aria-label="Forward" disabled>${I.fwd}</button><button data-reload aria-label="Refresh">${I.reload}</button>
        <div class="en-addr">${I.lock}<span><i>https://</i><b>entra.microsoft.com</b><span class="en-path"></span></span></div></div>
      <header class="en-top"><span class="en-logo">${ICON}</span><span class="en-brand">Microsoft Entra admin center</span><span class="en-sp"></span><span class="en-acct"><b>${esc(E().ME)}</b><small>MOCHI CO. (${esc(E().DOMAIN.toUpperCase())})</small></span><span class="en-me" title="Mochi IT Admin">MA</span></header>
      <div class="en-body"><nav class="en-nav" aria-label="Microsoft Entra admin center">${NAV.map(n => n.length === 1 ? `<p class="en-navh">${esc(n[0])}</p>` : `<button data-nav="${n[0]}">${I[n[1]]}<span>${esc(n[2])}</span></button>`).join('')}</nav>
        <main class="en-main"></main></div>
      <div class="en-dlg" hidden></div>
      <div class="en-lock" hidden><div class="en-lockcard">${ICON}<h2>Microsoft Entra admin center</h2><p>Opens in <b>chapter 13</b>, when you become Mochi Co.'s Cloud Administrator.</p><p class="en-dim">Our AD accounts are copied to the cloud (Microsoft Entra ID) for email, Teams and the tills. This is where you look after them: MFA, Conditional Access and which apps may touch company data.</p></div></div>
    </div>`;
    const $ = s => el.querySelector(s);
    const root = $('.en'), main = $('.en-main'), dlg = $('.en-dlg'), pathEl = $('.en-path');
    const W = () => { const w = ctx.world(); if (w) E().ensure(w); return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const changed = () => { if (ctx.changed) ctx.changed(); };
    const toast = m => { if (ctx.toast) ctx.toast(m); };
    const pill = p => `<span class="en-pill ${STATE_CLS[p.state]}">${esc(E().STATES[p.state])}</span>`;
    const yes = b => b ? 'Yes' : 'No';

    // ---------- navigation ----------
    function snap() { return { page: S.page, sam: S.sam, utab: S.utab, pid: S.pid, appId: S.appId, atab: S.atab }; }
    function go(page, o, noHist) {
      o = o || {};
      const w = W(); if (!w) return;
      if (!noHist) { S.hist.push(snap()); if (S.hist.length > 30) S.hist.shift(); }
      S.page = page; S.dlg = null; S.phone = null;
      if (o.sam !== undefined) S.sam = o.sam;
      if (o.utab) S.utab = o.utab;
      if (o.appId !== undefined) S.appId = o.appId;
      if (o.atab) S.atab = o.atab;
      if (page === 'user') { if (!o.utab && o.sam) S.utab = 'overview'; if (o.sam) Object.assign(S.si, { tab: 'inter', user: '', app: '', status: '', client: '', ip: '' }); S.si.sel = null; }
      if (page === 'app' && o.appId) { S.atab = o.atab || 'overview'; S.appOn = null; }
      if (page === 'signins') { S.si.sel = null; if (!o.keep) Object.assign(S.si, { user: '', app: '', status: '', client: '', ip: '' }); }
      if (page === 'consent') S.cons = null;
      if (page === 'policy') { S.pid = o.pid || 'new'; S.form = formFor(w, S.pid); }
      looked(w);
      render();
      main.scrollTop = 0;
    }
    // Reading a page leaves a trace in the change log, like the real audit of who looked at what.
    function looked(w) {
      const e = E(), by = 'gui';
      if (S.page === 'user') {
        if (S.utab === 'overview') e.readUser(w, S.sam, by);
        else if (S.utab === 'methods') e.readMethods(w, S.sam, by);
        else e.readSignins(w, by);
      } else if (S.page === 'ca' || S.page === 'policy') e.readCA(w, by);
      else if (S.page === 'apps' || S.page === 'app') e.readApps(w, by);
      else if (S.page === 'consent') e.readConsent(w, by);
      else if (S.page === 'signins') e.readSignins(w, by);
      else if (S.page === 'audit') e.readAudit(w, by);
      else return;
      changed();
    }
    function back() { const h = S.hist.pop(); if (!h) return; Object.assign(S, h); if (S.page === 'policy') S.form = formFor(W(), S.pid); S.dlg = null; render(); }
    const PATHS = {
      home: () => '/#home', users: () => '/#view/Microsoft_AAD_UsersAndTenants/UserManagementMenuBlade/~/AllUsers',
      user: w => { const u = E().user(w, S.sam); return `/#view/Microsoft_AAD_UsersAndTenants/UserProfileMenuBlade/~/${{ overview: 'overview', methods: 'UserAuthMethods', signins: 'SignIns' }[S.utab]}/userId/${u ? u.id : ''}`; },
      ca: () => '/#view/Microsoft_AAD_ConditionalAccess/ConditionalAccessBlade/~/Policies', policy: () => `/#view/Microsoft_AAD_ConditionalAccess/PolicyBlade/policyId/${S.pid}`,
      whatif: () => '/#view/Microsoft_AAD_ConditionalAccess/WhatIfBlade', apps: () => '/#view/Microsoft_AAD_IAM/StartboardApplicationsMenuBlade/~/AppAppsPreview',
      app: () => `/#view/Microsoft_AAD_IAM/ManagedAppMenuBlade/~/${{ overview: 'Overview', properties: 'Properties', permissions: 'Permissions' }[S.atab]}/objectId/${S.appId}`,
      consent: () => '/#view/Microsoft_AAD_IAM/ConsentPoliciesMenuBlade/~/UserSettings', signins: () => '/#view/Microsoft_AAD_IAM/SignInEventsV3Blade', audit: () => '/#view/Microsoft_AAD_IAM/AuditLogList.ReactView',
    };

    // ---------- small builders ----------
    const crumbs = parts => `<p class="en-crumbs">${parts.map(([l, nav]) => nav ? `<button class="en-lnk" data-nav="${nav}">${esc(l)}</button>` : `<span>${esc(l)}</span>`).join('<span class="en-sep">&gt;</span>')}</p>`;
    const head = (title, sub) => `<div class="en-ph"><h1>${title}</h1>${sub ? `<p class="en-dim">${sub}</p>` : ''}</div>`;
    const cmd = (attr, icon, label, extra) => `<button class="en-cmd" ${attr} ${extra || ''}>${I[icon] || ''}<span>${esc(label)}</span></button>`;
    const kv = rows => `<dl class="en-kv">${rows.filter(Boolean).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
    const banner = (kind, html) => `<div class="en-ban ${kind}">${I[kind === 'bad' ? 'warn' : kind === 'ok' ? 'check' : 'info']}<div>${html}</div></div>`;
    const sorted = w => E().users(w).slice().sort((a, b) => a.display.localeCompare(b.display));

    // ---------- home ----------
    function score(w) {
      const e = E();
      const admin = e.policy(w, e.guid('ca:mfa-admins'));
      return [
        ['Require multifactor authentication for administrative roles', !!admin && admin.state === 'enabled' && e.evaluate(w, 'it-admin', 'browser').mfa],
        ['Ensure all users can complete multifactor authentication', e.users(w).filter(u => u.enabled && u.synced).every(u => e.mfaMethods(w, u.sam).length > 0)],
        ['Enable policy to block legacy authentication', e.evaluate(w, 'ttaro', 'other').blocked && e.evaluate(w, 'mwhiskers', 'exchangeActiveSync').blocked],
        ['Do not allow users to grant consent to unreliable applications', e.consent(w).user !== 'legacy'],
        ['Designate more than one Global Administrator', true],
      ];
    }
    function homeHTML(w) {
      const e = E(), us = e.users(w), sc = score(w), done = sc.filter(x => x[1]).length;
      return head('Mochi Co.', 'Overview') + `<div class="en-cards">
        <section class="en-card"><h2>Basic information</h2>${kv([['Name', esc(e.TENANT.name)], ['Tenant ID', `<span class="en-mono">${esc(e.TENANT.id)}</span>`], ['Primary domain', esc(e.TENANT.domain)], ['License', esc(e.TENANT.license)],
          ['Users', String(us.length)], ['Microsoft Entra Connect', 'Sync enabled. Last sync: less than 1 hour ago. Password writeback: On'], ['On-premises domain', esc(e.TENANT.onprem)]])}</section>
        <section class="en-card"><h2>Identity Secure Score</h2><p class="en-big">${done} <small>of ${sc.length} recommended actions done</small></p>
          <ul class="en-score">${sc.map(([t, ok]) => `<li class="${ok ? 'ok' : 'todo'}">${ok ? I.check : I.warn}<span>${esc(t)}</span><b>${ok ? 'Completed' : 'To address'}</b></li>`).join('')}</ul></section>
        <section class="en-card"><h2>Quick links</h2><div class="en-quick">${[['users', 'Users'], ['ca', 'Conditional Access'], ['apps', 'Enterprise applications'], ['signins', 'Sign-in logs'], ['audit', 'Audit logs']].map(([k, l]) => `<button class="en-btn" data-nav="${k}">${esc(l)}</button>`).join('')}</div>
          <p class="en-dim small">Synced users come from DC01's Active Directory. Change their names, passwords and enabled state there (or reset passwords here: password writeback sends them to AD).</p></section></div>`;
    }

    // ---------- users ----------
    function usersHTML(w) {
      const q = lc(S.uq), all = sorted(w).filter(u => !q || lc(u.display).includes(q) || lc(u.upn).includes(q));
      return crumbs([['Home', 'home'], ['Users']]) + head('Users', 'All users') +
        `<div class="en-bar"><input class="en-in en-search" data-q="users" value="${esc(S.uq)}" placeholder="Search by name or sign-in name" aria-label="Search users" autocomplete="off" spellcheck="false"><span class="en-dim small">${all.length} users found</span></div>
        <div class="en-tblwrap"><table class="en-tbl"><thead><tr><th>Display name</th><th>User principal name</th><th>User type</th><th>On-premises sync</th><th>Account enabled</th></tr></thead><tbody>
        ${all.map(u => `<tr><td><button class="en-lnk" data-user="${esc(u.sam)}">${esc(u.display)}</button></td><td>${esc(u.upn)}</td><td>Member</td><td>${yes(u.synced)}</td><td>${u.enabled ? 'Yes' : '<b class="en-bad">No</b>'}</td></tr>`).join('')}</tbody></table></div>`;
    }
    function userHTML(w) {
      const e = E(), u = e.user(w, S.sam);
      if (!u) return usersHTML(w);
      const tabs = [['overview', 'Overview'], ['methods', 'Authentication methods'], ['signins', 'Sign-in logs']];
      let body = '';
      if (S.utab === 'overview') {
        body = `<div class="en-cmds">${cmd('data-act="resetpwd"', 'refresh', 'Reset password')}${cmd('data-act="revoke"', 'x', 'Revoke sessions')}</div>
          ${u.synced ? banner('info', 'This user is synced from on-premises Active Directory (DC01). Change their name, phone and enabled state there. Password resets here are written back to AD.') : ''}
          <section class="en-card">${kv([['Display name', esc(u.display)], ['User principal name', esc(u.upn)], ['Object ID', `<span class="en-mono">${esc(u.id)}</span>`], ['User type', 'Member'],
            ['Account enabled', u.enabled ? 'Yes' : '<b class="en-bad">No</b>' + (u.synced ? ' <span class="en-dim">(disabled in AD)</span>' : '')], ['Job title', esc(u.title || '-')], ['Department', esc(u.dept || '-')],
            ['Business phone', esc(u.phone || '-')], ['Assigned roles', esc(u.roles.join(', ') || 'None')], ['On-premises sync enabled', yes(u.synced)], u.synced ? ['On-premises SAM account name', esc(u.sam)] : null,
            u.synced ? ['On-premises user principal name', esc(u.onprem)] : null, ['Created', esc(day(u.created))]])}</section>`;
      } else if (S.utab === 'methods') {
        const s = e.st(w, u.sam), ms = e.methods(w, u.sam);
        body = `<div class="en-cmds">${cmd('data-act="addmethod"', 'plus', 'Add authentication method')}${cmd('data-act="resetpwd"', 'refresh', 'Reset password')}${cmd('data-act="rereg"', 'shield', 'Require re-register multifactor authentication')}</div>
          ${s.rereg ? banner('info', `${esc(u.display)} will be asked to register for multifactor authentication again at the next sign-in.`) : ''}
          ${S.phone ? phoneFormHTML() : ''}
          <section class="en-card"><h2>Usable authentication methods</h2><div class="en-tblwrap"><table class="en-tbl"><thead><tr><th>Authentication method</th><th>Detail</th><th>Added</th><th></th></tr></thead><tbody>
          ${ms.map(m => `<tr><td>${esc(e.METHOD_NAME[m.type] || m.type)}</td><td>${esc(m.type === 'phone' ? `${m.phone} (${m.phoneType === 'mobile' ? 'Mobile' : m.phoneType === 'office' ? 'Office' : 'Alternate mobile'})` : m.type === 'password' ? '' : m.name)}</td><td>${esc(day(m.created))}</td>
            <td class="en-nowrap">${m.type === 'password' ? '' : `<button class="en-icobtn" data-delmethod="${esc(m.id)}" title="Delete" aria-label="Delete ${esc(e.methodText(m))}">${I.trash}</button>`}</td></tr>`).join('')}</tbody></table></div>
          <p class="en-dim small">Users manage their own methods at mysignins.microsoft.com (Security info). Deleting a method doesn't sign out devices that already have a session: use Revoke sessions for that.</p></section>`;
      } else body = signinsHTML(w, u.sam);
      return crumbs([['Home', 'home'], ['Users', 'users'], [u.display]]) + `<div class="en-ph en-uh"><span class="en-av">${esc((u.given[0] || '?') + (u.surname[0] || ''))}</span><div><h1>${esc(u.display)}</h1><p class="en-dim">${esc(u.upn)}</p></div></div>
        <div class="en-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-utab="${k}" class="${S.utab === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>${body}`;
    }
    function phoneFormHTML() {
      const f = S.phone;
      return `<section class="en-card en-form"><h2>Add authentication method</h2><div class="en-grid"><label for="en-pm">Choose method</label><select id="en-pm" disabled><option>Phone number</option></select>
        <label for="en-pn">Phone number</label><input id="en-pn" class="en-in" data-pf="phone" value="${esc(f.phone)}" placeholder="+1 5550124" autocomplete="off">
        <label for="en-pt">Phone type</label><select id="en-pt" data-pf="type">${[['mobile', 'Mobile'], ['alternateMobile', 'Alternate mobile'], ['office', 'Office']].map(([k, l]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <p class="en-dim small">Only add a number you've checked really belongs to this person. Anyone who has that phone can approve their sign-ins.</p>
        ${f.err ? `<p class="en-err">${esc(f.err)}</p>` : ''}<div class="en-row"><button class="en-primary" data-act="savephone">Add</button><button class="en-btn" data-act="cancelphone">Cancel</button></div></section>`;
    }

    // ---------- sign-in logs ----------
    function signinsHTML(w, sam) {
      const e = E(), f = S.si;
      const all = e.signins(w).filter(s => !sam || s.sam === sam);
      const list = all.filter(s => (f.tab === 'inter') === s.inter).filter(s => !f.user || lc(s.upn).includes(lc(f.user)) || lc(s.name).includes(lc(f.user)))
        .filter(s => !f.app || lc(s.app).includes(lc(f.app))).filter(s => !f.status || s.status === f.status).filter(s => !f.client || s.client === f.client).filter(s => !f.ip || s.ip.includes(f.ip.trim()));
      const nInter = all.filter(s => s.inter).length, nNon = all.length - nInter;
      const sel = f.sel && all.find(s => s.id === f.sel);
      const st = s => `<span class="en-st ${s.status === 'Success' ? 'ok' : s.status === 'Failure' ? 'bad' : 'int'}">${esc(s.status)}</span>`;
      const ca = s => ({ success: 'Success', failure: 'Failure', notApplied: 'Not Applied' }[s.ca] || s.ca);
      return `<div class="en-tabs en-sitabs" role="tablist"><button role="tab" data-sitab="inter" class="${f.tab === 'inter' ? 'on' : ''}">User sign-ins (interactive) <small>${nInter}</small></button><button role="tab" data-sitab="non" class="${f.tab === 'non' ? 'on' : ''}">User sign-ins (non-interactive) <small>${nNon}</small></button></div>
        <div class="en-filters">${sam ? '' : `<label>Username<input class="en-in" data-sif="user" value="${esc(f.user)}" autocomplete="off" spellcheck="false"></label>`}
          <label>Application<input class="en-in" data-sif="app" value="${esc(f.app)}" autocomplete="off" spellcheck="false"></label>
          <label>Status<select data-sif="status"><option value="">All</option>${['Success', 'Failure', 'Interrupted'].map(x => `<option ${f.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Client app<select data-sif="client"><option value="">All</option>${SI_CLIENTS.map(x => `<option ${f.client === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
          <label>IP address<input class="en-in" data-sif="ip" value="${esc(f.ip)}" autocomplete="off" spellcheck="false"></label>
          <span class="en-dim small">Date: last 7 days · ${list.length} shown</span></div>
        <div class="en-tblwrap en-sitbl"><table class="en-tbl en-click"><thead><tr><th>Date</th>${sam ? '' : '<th>User</th>'}<th>Application</th><th>Status</th><th>IP address</th><th>Location</th><th>Client app</th><th>Conditional Access</th></tr></thead><tbody>
        ${list.slice(0, 200).map(s => `<tr data-si="${esc(s.id)}" class="${sel && sel.id === s.id ? 'sel' : ''}" tabindex="0"><td class="en-nowrap">${esc(when(s.t))}</td>${sam ? '' : `<td>${esc(s.name)}</td>`}<td>${esc(s.app)}</td><td>${st(s)}</td><td class="en-mono">${esc(s.ip)}</td><td>${esc(s.loc)}</td><td>${esc(s.client)}</td><td>${esc(ca(s))}</td></tr>`).join('')
          || `<tr><td colspan="8" class="en-dim">No sign-ins match. ${f.tab === 'inter' && nNon ? 'Try the non-interactive tab.' : ''}</td></tr>`}</tbody></table></div>
        ${sel ? `<section class="en-card en-sidet"><div class="en-row en-between"><h2>Activity details: sign-ins</h2><button class="en-icobtn" data-si="" aria-label="Close details">${I.x}</button></div>
          <div class="en-detgrid"><div><h3>Basic info</h3>${kv([['Date', esc(when(sel.t))], ['Request ID', `<span class="en-mono">${esc(sel.id)}</span>`], ['User', esc(sel.name)], ['Username', esc(sel.upn)], ['Application', esc(sel.app)],
            ['Client app', esc(sel.client)], ['Status', st(sel)], ['Sign-in error code', esc(sel.code || '0')], ['Failure reason', esc(e.ERRORS[sel.code] || 'Other.')], ['Sign-in type', sel.inter ? 'Interactive' : 'Non-interactive (an app refreshing its token)']])}</div>
          <div><h3>Location and device</h3>${kv([['IP address', `<span class="en-mono">${esc(sel.ip)}</span>`], ['Location', esc(sel.loc)], ['Operating system', esc(sel.os || 'Unknown')], ['Browser', esc(sel.browser || '-')]])}
            <h3>Authentication details</h3>${kv([['Authentication requirement', esc(sel.auth)], ['MFA', esc(sel.mfa || (/^Single/.test(sel.auth) ? 'Not required: password only' : '-'))]])}
            <h3>Conditional Access</h3>${kv([['Status', esc(ca(sel))]])}${sel.pol.length ? `<ul class="en-pols">${sel.pol.map(p => `<li><b>${esc(p[0])}</b>: ${esc(p[1])}</li>`).join('')}</ul>` : '<p class="en-dim small">No Conditional Access policy covered this sign-in.</p>'}</div></div></section>` : ''}`;
    }
    function signinsPageHTML(w) { return crumbs([['Home', 'home'], ['Sign-in logs']]) + head('Sign-in logs', 'Who signed in, to what, from where, and what Conditional Access did') + `<div class="en-cmds">${cmd('data-reload', 'refresh', 'Refresh')}</div>` + signinsHTML(w, null); }

    // ---------- audit logs ----------
    function auditHTML(w) {
      const e = E(), f = S.au, cats = [...new Set(e.audits(w).map(a => a.cat))].sort();
      const list = e.audits(w).filter(a => (!f.q || lc(a.act).includes(lc(f.q)) || lc(a.target).includes(lc(f.q))) && (!f.cat || a.cat === f.cat));
      const sel = f.sel && list.find(a => a.id === f.sel);
      return crumbs([['Home', 'home'], ['Audit logs']]) + head('Audit logs', 'Every change to users, apps and policies, and who made it') + `<div class="en-cmds">${cmd('data-reload', 'refresh', 'Refresh')}</div>
        <div class="en-filters"><label>Activity<input class="en-in" data-auf="q" value="${esc(f.q)}" placeholder="like Consent to application" autocomplete="off" spellcheck="false"></label>
          <label>Category<select data-auf="cat"><option value="">All</option>${cats.map(c => `<option ${f.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><span class="en-dim small">${list.length} shown</span></div>
        <div class="en-tblwrap"><table class="en-tbl en-click"><thead><tr><th>Date</th><th>Service</th><th>Category</th><th>Activity</th><th>Status</th><th>Target(s)</th><th>Initiated by (actor)</th></tr></thead><tbody>
        ${list.slice(0, 200).map(a => `<tr data-au="${esc(a.id)}" class="${sel && sel.id === a.id ? 'sel' : ''}" tabindex="0"><td class="en-nowrap">${esc(when(a.t))}</td><td>${esc(a.svc)}</td><td>${esc(a.cat)}</td><td>${esc(a.act)}</td><td>success</td><td>${esc(a.target)}</td><td>${esc(a.by)}</td></tr>`).join('') || '<tr><td colspan="7" class="en-dim">Nothing matches.</td></tr>'}</tbody></table></div>
        ${sel ? `<section class="en-card"><div class="en-row en-between"><h2>Audit log details</h2><button class="en-icobtn" data-au="" aria-label="Close details">${I.x}</button></div>${kv([['Date', esc(when(sel.t))], ['Activity', esc(sel.act)], ['Service', esc(sel.svc)], ['Category', esc(sel.cat)],
          ['Initiated by', esc(sel.by)], ['Target', esc(sel.target)], ['Result', 'success'], ['Details', esc(sel.detail || '-')]])}</section>` : ''}`;
    }

    // ---------- Conditional Access ----------
    function caHTML(w) {
      const e = E(), ps = e.policies(w);
      return crumbs([['Home', 'home'], ['Conditional Access']]) + head('Conditional Access | Policies', 'If-then rules Entra checks at every sign-in') +
        `<div class="en-cmds">${cmd('data-newpolicy', 'plus', 'New policy')}${cmd('data-nav="whatif"', 'shield', 'What If')}${cmd('data-reload', 'refresh', 'Refresh')}</div>
        <div class="en-tblwrap"><table class="en-tbl"><thead><tr><th>Policy name</th><th>State</th><th>Users</th><th>Client apps</th><th>Grant</th><th>Modified</th></tr></thead><tbody>
        ${ps.map(p => { const s = e.policySummary(w, p); return `<tr><td><button class="en-lnk" data-policy="${esc(p.id)}">${esc(p.name)}</button></td><td>${pill(p)}</td><td>${esc(s.who)}${s.ex.length ? `<br><small class="en-dim">Excluded: ${esc(s.ex.join(', '))}</small>` : ''}</td><td>${esc(s.ct)}</td><td>${esc(s.g)}</td><td class="en-nowrap">${esc(day(p.modified))}</td></tr>`; }).join('')
          || '<tr><td colspan="6" class="en-dim">No policies.</td></tr>'}</tbody></table></div>
        <p class="en-dim small">Conditional Access needs Microsoft Entra ID P1. Report-only policies only record what they would do. Leave the break-glass account out of every policy.</p>`;
    }
    function formFor(w, pid) {
      const e = E(), p = pid && pid !== 'new' ? e.policy(w, pid) : null;
      if (!p) return { id: null, name: '', state: 'enabledForReportingButNotEnforced', mode: 'all', inc: [], roles: [], exc: [], excRoles: [], ctOn: false, ct: ['browser', 'mobileAppsAndDesktopClients'], grant: 'grant', mfa: true, other: [], err: '', hint: '' };
      const us = p.users, all = p.clientAppTypes.includes('all');
      return { id: p.id, name: p.name, state: p.state, mode: us.include.includes('All') ? 'all' : us.include.includes('None') ? 'none' : us.includeRoles.length && !us.include.length ? 'roles' : 'select',
        inc: us.include.filter(x => x !== 'All' && x !== 'None'), roles: us.includeRoles.slice(), exc: us.exclude.slice(), excRoles: us.excludeRoles.slice(),
        ctOn: !all, ct: all ? ['browser', 'mobileAppsAndDesktopClients'] : p.clientAppTypes.slice(), grant: p.grant.controls.includes('block') ? 'block' : 'grant', mfa: p.grant.controls.includes('mfa'),
        other: p.grant.controls.filter(c => c !== 'mfa' && c !== 'block'), err: '', hint: '' };
    }
    function specOf(f) {
      return { id: f.id || undefined, name: f.name, state: f.state,
        users: { include: f.mode === 'all' ? ['All'] : f.mode === 'none' ? ['None'] : f.mode === 'select' ? f.inc.slice() : [], includeRoles: f.mode === 'roles' ? f.roles.slice() : [], exclude: f.exc.slice(), excludeRoles: f.excRoles.slice() },
        apps: { include: ['All'] }, clientAppTypes: f.ctOn ? f.ct.slice() : ['all'], grant: { op: 'OR', controls: f.grant === 'block' ? ['block'] : (f.mfa ? ['mfa'] : []).concat(f.other) } };
    }
    function policyHTML(w) {
      const e = E(), f = S.form, all = sorted(w), bg = e.bgId();
      if (!f) return caHTML(w);
      const chk = (grp, v, on, l, sub) => `<label class="en-chk"><input type="checkbox" data-fx="${grp}" value="${esc(v)}" ${on ? 'checked' : ''}><span>${esc(l)}${sub ? ` <small class="en-dim">${esc(sub)}</small>` : ''}</span></label>`;
      const rad = (grp, v, on, l) => `<label class="en-chk"><input type="radio" name="en-${grp}" data-fr="${grp}" value="${esc(v)}" ${on ? 'checked' : ''}><span>${esc(l)}</span></label>`;
      const lockout = f.grant === 'block' && f.mode === 'all' && !f.exc.includes(bg);
      return crumbs([['Home', 'home'], ['Conditional Access', 'ca'], [f.id ? f.name || 'Policy' : 'New']]) + head(f.id ? esc(f.name) : 'New Conditional Access policy', 'Users + target resources + conditions, then Block access or Grant access') +
        `<section class="en-card en-form en-pform">
        <div class="en-fsec"><h3>Name <span class="en-req">*</span></h3><input class="en-in" data-pf2="name" value="${esc(f.name)}" placeholder="Example: Block legacy authentication" autocomplete="off" aria-label="Policy name"></div>
        <div class="en-fsec"><h3>Users</h3><div class="en-two"><div><h4>Include</h4>${rad('mode', 'none', f.mode === 'none', 'None')}${rad('mode', 'all', f.mode === 'all', 'All users')}${rad('mode', 'select', f.mode === 'select', 'Select users and groups')}${rad('mode', 'roles', f.mode === 'roles', 'Directory roles')}
            ${f.mode === 'select' ? `<div class="en-pick">${all.map(u => chk('inc', u.id, f.inc.includes(u.id), u.display, u.upn)).join('')}</div>` : ''}
            ${f.mode === 'roles' ? `<div class="en-pick">${Object.keys(e.ROLES).map(r => chk('roles', e.ROLES[r], f.roles.includes(e.ROLES[r]), r)).join('')}</div>` : ''}</div>
          <div><h4>Exclude <small class="en-dim">(users and groups)</small></h4><div class="en-pick">${all.map(u => chk('exc', u.id, f.exc.includes(u.id), u.display, u.id === bg ? 'emergency access account' : '')).join('')}</div></div></div></div>
        <div class="en-fsec"><h3>Target resources</h3><p>All resources <small class="en-dim">(formerly "All cloud apps"): every app that signs in with Mochi Co. accounts.</small></p></div>
        <div class="en-fsec"><h3>Conditions: Client apps</h3><div class="en-row">${rad('cton', 'no', !f.ctOn, 'Configure: No (any client app)')}${rad('cton', 'yes', f.ctOn, 'Configure: Yes')}</div>
          ${f.ctOn ? `<div class="en-two"><div><h4>Modern authentication clients</h4>${chk('ct', 'browser', f.ct.includes('browser'), 'Browser')}${chk('ct', 'mobileAppsAndDesktopClients', f.ct.includes('mobileAppsAndDesktopClients'), 'Mobile apps and desktop clients')}</div>
            <div><h4>Legacy authentication clients</h4>${chk('ct', 'exchangeActiveSync', f.ct.includes('exchangeActiveSync'), 'Exchange ActiveSync clients')}${chk('ct', 'other', f.ct.includes('other'), 'Other clients', 'IMAP, POP, SMTP and other old protocols')}</div></div>` : ''}</div>
        <div class="en-fsec"><h3>Grant</h3>${rad('grant', 'block', f.grant === 'block', 'Block access')}${rad('grant', 'grant', f.grant === 'grant', 'Grant access')}
          ${f.grant === 'grant' ? `<div class="en-indent">${chk('mfa', 'mfa', f.mfa, 'Require multifactor authentication')}</div>` : ''}</div>
        <div class="en-fsec"><h3>Enable policy</h3><div class="en-seg" role="radiogroup" aria-label="Enable policy">${[['enabledForReportingButNotEnforced', 'Report-only'], ['enabled', 'On'], ['disabled', 'Off']].map(([k, l]) => `<button role="radio" aria-checked="${f.state === k}" data-state="${k}" class="${f.state === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        ${lockout ? banner('bad', '<b>Don\'t lock yourself out!</b> This policy blocks all users, including every admin. Exclude the break-glass account (Break Glass, emergency access).') : ''}
        ${f.err ? `<p class="en-err">${esc(f.err)}${f.hint ? `<br><small>${esc(f.hint)}</small>` : ''}</p>` : ''}
        <div class="en-row"><button class="en-primary" data-savepolicy>${f.id ? 'Save' : 'Create'}</button><button class="en-btn" data-nav="ca">Cancel</button>${f.id ? `<span class="en-sp"></span><button class="en-btn en-danger" data-delpolicy>${I.trash}<span>Delete</span></button>` : ''}</div></section>`;
    }
    function whatifHTML(w) {
      const e = E(), r = S.wi.res;
      const res = r ? (() => {
        const on = r.rows.filter(x => x.applies), off = r.rows.filter(x => !x.applies);
        const verdict = r.blocked ? '<b class="en-bad">Blocked</b>' : r.mfa ? 'Allowed, with <b>multifactor authentication</b>' : '<b class="en-bad">Allowed with just a password</b> (no policy asks for MFA)';
        return `<section class="en-card"><h2>Result</h2><p class="en-big2">${verdict}</p>
          <h3>Policies that will apply</h3><div class="en-tblwrap"><table class="en-tbl"><thead><tr><th>Policy name</th><th>Grant controls</th><th>State</th></tr></thead><tbody>${on.map(x => `<tr><td>${esc(x.p.name)}</td><td>${x.result === 'block' ? (x.legacyMfa ? 'Require multifactor authentication: this client app can\'t do MFA, so it\'s blocked' : 'Block access') : 'Require multifactor authentication'}</td><td>${pill(x.p)}${x.reportOnly ? ' <small class="en-dim">only recorded</small>' : ''}</td></tr>`).join('') || '<tr><td colspan="3" class="en-dim">None.</td></tr>'}</tbody></table></div>
          <h3>Policies that will not apply</h3><div class="en-tblwrap"><table class="en-tbl"><thead><tr><th>Policy name</th><th>Reasons why the policy will not apply</th></tr></thead><tbody>${off.map(x => `<tr><td>${esc(x.p.name)}</td><td>${esc(x.why)}</td></tr>`).join('') || '<tr><td colspan="2" class="en-dim">None.</td></tr>'}</tbody></table></div></section>`;
      })() : '';
      return crumbs([['Home', 'home'], ['Conditional Access', 'ca'], ['What If']]) + head('What If', 'See which policies apply to a sign-in, before it happens') +
        `<section class="en-card en-form"><div class="en-grid"><label for="en-wu">User</label><select id="en-wu" data-wi="sam">${sorted(w).map(u => `<option value="${esc(u.sam)}" ${S.wi.sam === u.sam ? 'selected' : ''}>${esc(u.display)} (${esc(u.upn)})</option>`).join('')}</select>
          <label for="en-wc">Client app</label><select id="en-wc" data-wi="ct">${e.CLIENTS.map(([k, l]) => `<option value="${k}" ${S.wi.ct === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <span>Target resources</span><span>All resources</span></div><div class="en-row"><button class="en-primary" data-whatif>What If</button><button class="en-btn" data-nav="ca">Back to policies</button></div></section>${res}`;
    }

    // ---------- enterprise apps ----------
    const logo = a => `<span class="en-alogo" style="background:${esc(a.color)}">${esc(a.name.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase())}</span>`;
    const pub = a => a.verified ? `${esc(a.publisher)} <span class="en-ver" title="Verified publisher">${I.badge}</span>` : `${esc(a.publisher)} <span class="en-unver">Unverified</span>`;
    function appsHTML(w) {
      const e = E();
      return crumbs([['Home', 'home'], ['Enterprise applications']]) + head('Enterprise applications | All applications', 'Apps that can sign people in or use Mochi Co. data') +
        `<div class="en-cmds">${cmd('data-nav="consent"', 'consent', 'Consent and permissions')}${cmd('data-reload', 'refresh', 'Refresh')}</div>
        <div class="en-tblwrap"><table class="en-tbl"><thead><tr><th>Name</th><th>Publisher</th><th>Application ID</th><th>Created on</th><th>Enabled for sign-in</th><th>Permissions</th></tr></thead><tbody>
        ${e.apps(w).map(a => `<tr><td><button class="en-lnk en-aname" data-app="${esc(a.id)}">${logo(a)}<span>${esc(a.name)}</span></button></td><td>${pub(a)}</td><td class="en-mono">${esc(a.appId)}</td><td class="en-nowrap">${esc(day(a.created))}</td><td>${a.enabled ? 'Yes' : '<b class="en-bad">No</b>'}</td><td>${e.grants(w, a.id).length} grant(s)</td></tr>`).join('')
          || '<tr><td colspan="6" class="en-dim">No enterprise applications.</td></tr>'}</tbody></table></div>`;
    }
    function appHTML(w) {
      const e = E(), a = e.app(w, S.appId);
      if (!a) return appsHTML(w);
      const tabs = [['overview', 'Overview'], ['properties', 'Properties'], ['permissions', 'Permissions']];
      let body = '';
      if (S.atab === 'overview') body = `${a.verified ? '' : banner('bad', '<b>Unverified publisher.</b> Microsoft hasn\'t checked who made this app.')}<section class="en-card">${kv([['Name', esc(a.name)], ['Publisher', pub(a)], ['Application ID', `<span class="en-mono">${esc(a.appId)}</span>`],
        ['Object ID', `<span class="en-mono">${esc(a.id)}</span>`], ['Homepage URL', esc(a.home || '-')], ['Created on', esc(day(a.created))], ['Enabled for users to sign-in?', yes(a.enabled)], ['About', esc(a.about || '-')]])}</section>`;
      else if (S.atab === 'properties') {
        const on = S.appOn == null ? a.enabled : S.appOn;
        body = `<section class="en-card en-form"><h2>Properties</h2><div class="en-grid"><span>Name</span><span>${esc(a.name)}</span><span>Enabled for users to sign-in?</span><div class="en-seg" role="radiogroup" aria-label="Enabled for users to sign-in">${[[true, 'Yes'], [false, 'No']].map(([v, l]) => `<button role="radio" aria-checked="${on === v}" data-appon="${v}" class="${on === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
          <p class="en-dim small">No means nobody can sign in to the app, and it can't get new tokens to use anyone's data.</p>
          <div class="en-row"><button class="en-primary" data-saveapp ${on === a.enabled ? 'disabled' : ''}>Save</button><span class="en-sp"></span><button class="en-btn en-danger" data-delapp>${I.trash}<span>Delete</span></button></div></section>`;
      } else {
        const gs = e.grants(w, a.id), admin = gs.filter(g => !g.sam), userg = gs.filter(g => g.sam);
        const rows = list => list.map(g => g.scope.split(/\s+/).map((sc, i) => `<tr><td>Microsoft Graph</td><td class="en-mono">${esc(sc)}</td><td>Delegated</td>${i === 0 ? `<td rowspan="${g.scope.split(/\s+/).length}">${g.sam ? esc(e.dname(w, g.sam)) : 'An administrator, for everyone'}<br><small class="en-dim">${esc(day(g.created))}</small></td><td rowspan="${g.scope.split(/\s+/).length}"><button class="en-btn" data-revokegrant="${esc(g.id)}">Revoke</button></td>` : ''}</tr>`).join('')).join('');
        body = `<section class="en-card"><h2>Admin consent</h2><p class="en-dim small">Permissions an administrator approved for everyone.</p><div class="en-tblwrap"><table class="en-tbl"><thead><tr><th>API name</th><th>Claim value</th><th>Type</th><th>Granted by</th><th></th></tr></thead><tbody>${rows(admin) || '<tr><td colspan="5" class="en-dim">None.</td></tr>'}</tbody></table></div></section>
          <section class="en-card"><h2>User consent</h2><p class="en-dim small">Permissions people gave this app for themselves, on its "Permissions requested" screen.</p><div class="en-tblwrap"><table class="en-tbl"><thead><tr><th>API name</th><th>Claim value</th><th>Type</th><th>Granted by</th><th></th></tr></thead><tbody>${rows(userg) || '<tr><td colspan="5" class="en-dim">None.</td></tr>'}</tbody></table></div>
          <p class="en-dim small"><b>Mail.Read</b> reads their mail. <b>Mail.Send</b> sends mail as them. <b>offline_access</b> keeps working when they're away. <b>User.Read</b> reads their profile.</p></section>`;
      }
      return crumbs([['Home', 'home'], ['Enterprise applications', 'apps'], [a.name]]) + `<div class="en-ph en-uh">${logo(a)}<div><h1>${esc(a.name)}</h1><p class="en-dim">Enterprise Application</p></div></div>
        <div class="en-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-atab="${k}" class="${S.atab === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>${body}`;
    }
    function consentHTML(w) {
      const e = E(), c = e.consent(w), f = S.cons || (S.cons = { user: c.user, adminRequests: c.adminRequests });
      const opt = (k, sub) => `<label class="en-chk en-opt"><input type="radio" name="en-cons" data-cons="${k}" ${f.user === k ? 'checked' : ''}><span><b>${esc(e.CONSENT[k])}</b>${k === 'low' ? ' <small class="en-rec">Recommended</small>' : ''}<br><small class="en-dim">${esc(sub)}</small></span></label>`;
      const dirty = f.user !== c.user || f.adminRequests !== c.adminRequests;
      return crumbs([['Home', 'home'], ['Enterprise applications', 'apps'], ['Consent and permissions']]) + head('Consent and permissions | User consent settings', 'Can people say yes to apps by themselves?') +
        `<section class="en-card en-form"><h2>User consent for applications</h2>
          ${opt('none', 'Only an administrator can give an app permissions.')}
          ${opt('low', 'People can consent to apps from verified publishers (or our own), and only for low-risk permissions like signing in and reading their profile.')}
          ${opt('legacy', 'People can let any app use their data. Risky: this is how consent phishing works.')}
          <h2>Admin consent requests</h2><label class="en-chk"><input type="checkbox" data-consreq ${f.adminRequests ? 'checked' : ''}><span>Users can request admin consent to apps they are unable to consent to</span></label>
          <div class="en-row"><button class="en-primary" data-savecons ${dirty ? '' : 'disabled'}>Save</button><button class="en-btn" data-nav="apps">Back to Enterprise applications</button></div></section>`;
    }

    // ---------- dialogs ----------
    function ask(title, html, okLabel, run, danger) { S.dlg = { title, html, ok: okLabel, run, danger }; renderDlg(); }
    function renderDlg() {
      const d = S.dlg;
      dlg.hidden = !d;
      if (!d) { dlg.innerHTML = ''; return; }
      dlg.innerHTML = `<div class="en-dlgcard" role="dialog" aria-modal="true" aria-label="${esc(d.title)}"><h2>${esc(d.title)}</h2>${d.html}<div class="en-row">${d.run ? `<button class="en-primary${d.danger ? ' en-dangerbg' : ''}" data-dlg="ok">${esc(d.ok)}</button><button class="en-btn" data-dlg="cancel">Cancel</button>` : `<button class="en-primary" data-dlg="cancel">${esc(d.ok || 'Close')}</button>`}</div></div>`;
      const b = dlg.querySelector('[data-dlg]'); if (b) b.focus();
    }
    function act(a, id) {
      const w = W(), e = E(), u = e.user(w, S.sam);
      if (a === 'revoke' && u) ask('Revoke sessions', `<p>Sign <b>${esc(u.display)}</b> out of every session on every device? Apps like Outlook have to sign in again, with MFA.</p>`, 'Yes, revoke', () => {
        e.revokeSessions(w, u.sam, 'gui'); changed(); toast(`Revoked all sessions for ${u.display}. Old refresh tokens stop working now.`);
      });
      else if (a === 'resetpwd' && u) ask('Reset password', `<p><b>${esc(u.display)}</b> gets a temporary password and must change it at the next sign-in.${u.synced ? ' Password writeback sends it to on-premises AD.' : ''}</p>`, 'Reset password', () => {
        const r = e.resetPassword(w, u.sam, 'gui'); changed();
        if (r.error) { S.dlg = { title: 'Couldn\'t reset the password', html: `<p class="en-err">${esc(r.error)}</p>` }; }
        else S.dlg = { title: 'Password reset', html: `<p>Temporary password for ${esc(u.display)}:</p><p class="en-pwd">${esc(r.pwd)}</p><p class="en-dim small">Give it to them in person or by phone (on the number HR has). They must change it when they sign in.</p>`, ok: 'Done' };
        return true;
      });
      else if (a === 'rereg' && u) ask('Require re-register multifactor authentication', `<p><b>${esc(u.display)}</b> will have to set up MFA again the next time they sign in.</p>`, 'OK', () => { e.requireReregister(w, u.sam, 'gui'); changed(); toast(`${u.display} will register for MFA again at the next sign-in.`); });
      else if (a === 'addmethod') { S.phone = { phone: '', type: 'mobile', err: '' }; render(); const i = main.querySelector('#en-pn'); if (i) i.focus(); }
      else if (a === 'cancelphone') { S.phone = null; render(); }
      else if (a === 'savephone' && u && S.phone) {
        const r = e.addPhone(w, u.sam, S.phone.phone, S.phone.type, 'gui');
        if (r.error) { S.phone.err = r.error; render(); return; }
        S.phone = null; changed(); render(); toast(`Added ${r.m.phone} to ${u.display}'s sign-in methods.`);
      }
    }

    // ---------- render ----------
    function render() {
      const w = ctx.world(); if (!w) return;
      E().ensure(w);
      const on = isOn();
      $('.en-lock').hidden = on; $('.en-body').hidden = !on; $('.en-top').hidden = !on;
      if (!on) { pathEl.textContent = '/#home'; dlg.hidden = true; return; }
      if (S.w !== w) { // a reset or a different ticket
        const first = !S.w; S.w = w;
        if (!first) { S.form = null; S.dlg = null; S.phone = null; S.cons = null; S.si.sel = null; S.au.sel = null; S.wi.res = null; S.hist = []; if (S.page === 'policy') S.page = 'ca'; }
      }
      if (S.page === 'user' && !E().user(w, S.sam)) S.page = 'users';
      if (S.page === 'app' && !E().app(w, S.appId)) S.page = 'apps';
      root.querySelectorAll('.en-nav [data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === (NAV_OF[S.page] || S.page)));
      pathEl.textContent = (PATHS[S.page] || PATHS.home)(w);
      const ae = document.activeElement, keepSel = ae && root.contains(ae) && ae.matches && ae.matches('input.en-in') ? ae : null;
      const key = keepSel ? ['data-q', 'data-sif', 'data-auf', 'data-pf', 'data-pf2'].map(k => keepSel.hasAttribute(k) ? `[${k}="${keepSel.getAttribute(k)}"]` : '').join('') : '';
      const caret = keepSel ? keepSel.selectionStart : null;
      main.innerHTML = { home: homeHTML, users: usersHTML, user: userHTML, ca: caHTML, policy: policyHTML, whatif: whatifHTML, apps: appsHTML, app: appHTML, consent: consentHTML, signins: signinsPageHTML, audit: auditHTML }[S.page](w);
      if (key) { const i = main.querySelector('input' + key); if (i) { i.focus(); try { i.setSelectionRange(caret, caret); } catch (e) { } } }
      renderDlg();
    }

    // ---------- events ----------
    root.addEventListener('click', e => {
      const t = e.target, w = W(); if (!w || !isOn()) return;
      const q = s => t.closest(s);
      let b;
      if ((b = q('[data-dlg]'))) {
        const d = S.dlg; S.dlg = null;
        if (b.dataset.dlg === 'ok' && d && d.run) { const keep = d.run(); if (keep !== true) S.dlg = null; }
        render(); return;
      }
      if (q('[data-back]')) { back(); return; }
      if (q('[data-reload]')) { looked(w); render(); toast('Refreshed.'); return; }
      if ((b = q('[data-nav]'))) { e.preventDefault(); go(b.dataset.nav); return; }
      if ((b = q('[data-user]'))) { go('user', { sam: b.dataset.user, utab: 'overview' }); return; }
      if ((b = q('[data-utab]'))) { go('user', { utab: b.dataset.utab }, true); return; }
      if ((b = q('[data-act]'))) { act(b.dataset.act); return; }
      if ((b = q('[data-delmethod]'))) {
        const u = E().user(w, S.sam), m = E().methods(w, S.sam).find(x => x.id === b.dataset.delmethod); if (!u || !m) return;
        ask('Delete authentication method', `<p>Delete <b>${esc(E().methodText(m))}</b> from ${esc(u.display)}?</p><p class="en-dim small">They can't use it to sign in any more.</p>`, 'Delete', () => {
          const r = E().deleteMethod(w, u.sam, m.id, 'gui'); changed(); if (r.error) toast(r.error); else toast(`Deleted ${E().methodText(m)}.`);
        }, true);
        return;
      }
      if ((b = q('[data-sitab]'))) { S.si.tab = b.dataset.sitab; S.si.sel = null; E().readSignins(w, 'gui'); changed(); render(); return; }
      if ((b = q('[data-si]'))) { S.si.sel = b.dataset.si || null; render(); return; }
      if ((b = q('[data-au]'))) { S.au.sel = b.dataset.au || null; render(); return; }
      if (q('[data-newpolicy]')) { go('policy', { pid: 'new' }); const i = main.querySelector('[data-pf2="name"]'); if (i) i.focus(); return; }
      if ((b = q('[data-policy]'))) { go('policy', { pid: b.dataset.policy }); return; }
      if ((b = q('[data-state]')) && S.form) { S.form.state = b.dataset.state; render(); return; }
      if (q('[data-savepolicy]') && S.form) {
        const f = S.form;
        if (f.ctOn && !f.ct.length) { f.err = 'Pick at least one client app, or set Configure to No.'; f.hint = ''; render(); return; }
        if (f.mode === 'select' && !f.inc.length) { f.err = 'Pick at least one user to include, or choose All users.'; f.hint = ''; render(); return; }
        if (f.mode === 'roles' && !f.roles.length) { f.err = 'Pick at least one directory role.'; f.hint = ''; render(); return; }
        const r = E().savePolicy(w, specOf(f), 'gui');
        if (r.error) { f.err = r.error; f.hint = r.hint || ''; render(); return; }
        changed(); toast(r.same ? 'No changes to save.' : r.created ? `Created "${r.p.name}" (${E().STATES[r.p.state]}).` : `Saved "${r.p.name}".`);
        S.form = null; go('ca', {}, true); return;
      }
      if (q('[data-delpolicy]') && S.form && S.form.id) {
        const p = E().policy(w, S.form.id); if (!p) return;
        ask('Delete policy', `<p>Delete <b>${esc(p.name)}</b> for good? To pause a policy, set it to Off instead.</p>`, 'Delete', () => { E().deletePolicy(w, p.id, 'gui'); changed(); toast(`Deleted "${p.name}".`); S.form = null; S.page = 'ca'; }, true);
        return;
      }
      if (q('[data-whatif]')) { S.wi.res = E().whatIf(w, S.wi.sam, S.wi.ct, 'gui'); changed(); render(); return; }
      if ((b = q('[data-app]'))) { go('app', { appId: b.dataset.app }); return; }
      if ((b = q('[data-atab]'))) { S.atab = b.dataset.atab; S.appOn = null; render(); pathEl.textContent = PATHS.app(); return; }
      if ((b = q('[data-appon]'))) { S.appOn = b.dataset.appon === 'true'; render(); return; }
      if (q('[data-saveapp]')) { const a = E().app(w, S.appId); if (!a || S.appOn == null) return; E().setAppEnabled(w, a.id, S.appOn, 'gui'); S.appOn = null; changed(); render(); toast(`${a.name}: enabled for users to sign-in = ${a.enabled ? 'Yes' : 'No'}.`); return; }
      if (q('[data-delapp]')) {
        const a = E().app(w, S.appId); if (!a) return;
        ask('Delete enterprise application', `<p>Delete <b>${esc(a.name)}</b> from Mochi Co.? Every permission anyone gave it goes too, and nobody can sign in to it.</p>`, 'Delete', () => { E().deleteApp(w, a.id, 'gui'); changed(); toast(`Deleted ${a.name}.`); S.page = 'apps'; }, true);
        return;
      }
      if ((b = q('[data-revokegrant]'))) {
        const g = E().grants(w).find(x => x.id === b.dataset.revokegrant); if (!g) return;
        const a = E().app(w, g.app);
        ask('Revoke permissions', `<p>Take back <b>${esc(g.scope)}</b> from ${esc(a ? a.name : 'this app')}${g.sam ? ` for ${esc(E().dname(w, g.sam))}` : ' for everyone'}?</p>`, 'Revoke', () => { E().revokeGrant(w, g.id, 'gui'); changed(); toast('Permissions revoked.'); }, true);
        return;
      }
      if (q('[data-savecons]') && S.cons) { const r = E().setConsent(w, S.cons, 'gui'); changed(); S.cons = null; render(); toast(r.same ? 'No changes to save.' : 'Saved the consent settings.'); return; }
    });
    root.addEventListener('input', e => {
      const t = e.target;
      if (t.matches('[data-q="users"]')) { S.uq = t.value; render(); }
      else if (t.matches('input[data-sif]')) { S.si[t.dataset.sif] = t.value; S.si.sel = null; render(); }
      else if (t.matches('input[data-auf]')) { S.au[t.dataset.auf] = t.value; S.au.sel = null; render(); }
      else if (t.matches('input[data-pf]') && S.phone) { S.phone[t.dataset.pf] = t.value; S.phone.err = ''; }
      else if (t.matches('input[data-pf2]') && S.form) { S.form[t.dataset.pf2] = t.value; }
    });
    root.addEventListener('change', e => {
      const t = e.target, f = S.form;
      if (t.matches('select[data-sif]')) { S.si[t.dataset.sif] = t.value; S.si.sel = null; render(); }
      else if (t.matches('select[data-auf]')) { S.au[t.dataset.auf] = t.value; S.au.sel = null; render(); }
      else if (t.matches('select[data-pf]') && S.phone) S.phone[t.dataset.pf] = t.value;
      else if (t.matches('select[data-wi]')) { S.wi[t.dataset.wi] = t.value; S.wi.res = null; render(); }
      else if (t.matches('[data-cons]') && S.cons) { S.cons.user = t.dataset.cons; render(); }
      else if (t.matches('[data-consreq]') && S.cons) { S.cons.adminRequests = t.checked; render(); }
      else if (f && t.matches('[data-fr]')) {
        const g = t.dataset.fr;
        if (g === 'mode') f.mode = t.value; else if (g === 'cton') f.ctOn = t.value === 'yes'; else if (g === 'grant') { f.grant = t.value; if (t.value === 'grant' && !f.mfa && !f.other.length) f.mfa = true; }
        f.err = ''; render();
      } else if (f && t.matches('[data-fx]')) {
        const g = t.dataset.fx;
        if (g === 'mfa') f.mfa = t.checked;
        else { const arr = f[g]; const i = arr.indexOf(t.value); if (t.checked && i < 0) arr.push(t.value); if (!t.checked && i >= 0) arr.splice(i, 1); }
        f.err = ''; render();
      }
    });
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape' && S.dlg) { S.dlg = null; render(); return; }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('tr[data-si], tr[data-au]')) { e.preventDefault(); e.target.click(); return; }
      if (e.key === 'Enter' && e.target.matches && e.target.matches('input[data-pf]')) { e.preventDefault(); act('savephone'); }
    });
    render();
    return {
      render,
      closeDialogs() { S.dlg = null; renderDlg(); },
      onOpen(arg) {
        const w = W(); if (!w) return;
        const a = String(arg || '');
        let m;
        if (!isOn()) { render(); return; }
        if ((m = a.match(/^user:(.+)$/))) { const u = E().user(w, m[1]); if (u) go('user', { sam: u.sam, utab: 'overview' }); }
        else if ((m = a.match(/^app:(.+)$/))) { const x = E().appByName(w, m[1]) || E().app(w, m[1]); if (x) go('app', { appId: x.id }); }
        else if (PATHS[a] && a !== 'user' && a !== 'app' && a !== 'policy') go(a);
        else render();
        root.focus({ preventScroll: true });
      },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.entra = {
    title: 'Microsoft Entra admin center', short: 'Entra admin center', icon: ICON, size: [0.9, 0.9], kind: 'Website',
    keywords: ['entra', 'azure', 'azure ad', 'aad', 'cloud', 'microsoft 365', 'm365', 'mfa', 'conditional access', 'sign-in logs', 'signin', 'enterprise apps', 'consent', 'identity', 'tenant'],
    desktop: true, hidden: false, mount,
  };
})();
