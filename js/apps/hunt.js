// apps/hunt.js: Advanced hunting, the KQL page of Mochi Security Center (Microsoft Defender XDR), unlocked by Microsoft SC-200.
// The data and the KQL engine are in js/hunt.js (window.HUNT). This file is only the screen:
// schema on the left, the query editor, the results grid with "Take actions", and the Action center.
// onOpen(arg): 'query' | 'actions' | a KQL query to put in the editor.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const HN = () => window.HUNT;
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const when = t => { if (t == null || t === '') return ''; const d = new Date(t); if (isNaN(d)) return String(t); return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}`; };
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M24 4l16 6v12c0 10.5-7 18.6-16 22C15 40.6 8 32.5 8 22V10z" fill="#0f6cbd"/><path d="M24 4l16 6v12c0 10.5-7 18.6-16 22z" fill="#0c5aa0"/>
    <path d="M15 17h11M15 22h7M15 27h9" stroke="#cfe4fa" stroke-width="2.4" stroke-linecap="round"/><circle cx="29" cy="26" r="6" fill="#0f6cbd" stroke="#fff" stroke-width="2.6"/><path d="M33.4 30.4l5 5" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;
  const I = (() => {
    const s = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const shield = '<path d="M10 2.5c2.1 1.5 4.3 2.2 6.5 2.3v4.5c0 3.9-2.6 6.4-6.5 8.2-3.9-1.8-6.5-4.3-6.5-8.2V4.8C5.7 4.7 7.9 4 10 2.5z"/>';
    return {
      home: s('<path d="M3.5 8.6L10 3.5l6.5 5.1v7.4a.8.8 0 01-.8.8h-3.5v-5H7.8v5H4.3a.8.8 0 01-.8-.8z"/>'),
      alert: s(shield + '<path d="M10 6.6v4.2M10 13.3v.1"/>'),
      hunt: s(shield + '<circle cx="9.5" cy="9.3" r="2.2"/><path d="M11.1 10.9l1.7 1.7"/>'),
      desktop: s('<rect x="2.5" y="3.5" width="15" height="10" rx="1"/><path d="M7.5 16.5h5M10 13.5v3"/>'),
      mail: s('<path d="M17.5 9.5V6A1.5 1.5 0 0016 4.5H4A1.5 1.5 0 002.5 6v8A1.5 1.5 0 004 15.5h5.5"/><path d="M3 5.5l7 5.2 7-5.2"/><circle cx="14.2" cy="14" r="2.3"/><path d="M15.9 15.7l1.8 1.8"/>'),
      block: s('<circle cx="10" cy="10" r="7"/><path d="M5.1 14.9l9.8-9.8"/>'),
      play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4.2v11.6c0 .5.6.8 1 .5l9-5.8a.6.6 0 000-1L7 3.7c-.4-.3-1 0-1 .5z" fill="currentColor"/></svg>',
      table: s('<rect x="3" y="4" width="14" height="12" rx="1.2"/><path d="M3 8h14M8 8v8"/>'),
      col: s('<path d="M6 6h8M6 10h8M6 14h5"/>'),
      chev: s('<path d="M7.8 5.5l4.5 4.5-4.5 4.5"/>'),
      chevD: s('<path d="M5.5 7.8L10 12.3l4.5-4.5"/>'),
      bolt: s('<path d="M11 2.5L4.5 11h5l-1 6.5L15.5 9h-5z"/>'),
      x: s('<path d="M5 5l10 10M15 5L5 15"/>'),
      info: s('<circle cx="10" cy="10" r="7.5"/><path d="M10 9v5M10 6.3v.1"/>'),
      back: s('<path d="M11.5 5L6.5 10l5 5"/>'), fwd: s('<path d="M8.5 5l5 5-5 5"/>'), reload: s('<path d="M15.8 10a5.8 5.8 0 11-1.7-4.1M15.8 3.6v3.3h-3.3"/>'),
      lock: s('<rect x="5" y="9" width="10" height="7.5" rx="1.2"/><path d="M7 9V6.8a3 3 0 016 0V9"/>'),
    };
  })();
  const DEFAULT_Q = '// Pick a table on the left, or open Queries for examples.\n// Shift+Enter runs the query.\nDeviceProcessEvents\n| where Timestamp > ago(1d)\n| take 50';
  const SAMPLES = [
    ['Email', 'Mail from one domain', 'EmailEvents\n| where SenderFromDomain == "example.com"\n| project Timestamp, SenderFromAddress, RecipientEmailAddress, Subject, NetworkMessageId'],
    ['Email', 'Inbound mail in the last day', 'EmailEvents\n| where Timestamp > ago(1d) and EmailDirection == "Inbound"\n| project Timestamp, SenderFromAddress, RecipientEmailAddress, Subject'],
    ['Email', 'Who clicked links in email', 'UrlClickEvents\n| where ActionType == "ClickAllowed"\n| project Timestamp, AccountUpn, Url, NetworkMessageId'],
    ['Email', 'Busiest senders', 'EmailEvents\n| summarize Emails = count(), Mailboxes = dcount(RecipientEmailAddress) by SenderFromDomain\n| sort by Emails desc'],
    ['Devices', 'Every copy of a file (by hash)', 'DeviceProcessEvents\n| where SHA256 == "PASTE-THE-SHA256-HERE"\n| summarize Launches = count() by DeviceName, FileName'],
    ['Devices', 'Programs that start most often', 'DeviceProcessEvents\n| summarize Launches = count(), Devices = dcount(DeviceName) by FileName\n| sort by Launches desc'],
    ['Devices', 'What started a program (parents)', 'DeviceProcessEvents\n| where FileName =~ "cmd.exe"\n| project Timestamp, DeviceName, AccountName, ProcessCommandLine, InitiatingProcessFileName'],
    ['Files', 'Files created on the DC01 shares', 'DeviceFileEvents\n| where DeviceName == "DC01" and FolderPath startswith @"D:\\Shares"\n| project Timestamp, ActionType, FolderPath, InitiatingProcessAccountName'],
    ['Files', 'Files deleted in the last day', 'DeviceFileEvents\n| where ActionType == "FileDeleted" and Timestamp > ago(1d)\n| project Timestamp, DeviceName, FileName, InitiatingProcessFileName'],
  ];
  const RANGES = [['1d', 'Last 24 hours', 86400000], ['7d', 'Last 7 days', 7 * 86400000], ['30d', 'Last 30 days', 30 * 86400000]];
  const SHOW = 200;

  function mount(el, ctx) {
    const S = { w: null, tab: 'query', side: 'schema', open: { EmailEvents: true }, range: '7d', res: null, err: null, stale: false, sel: new Set(), cell: null, busy: false, dlg: null, msg: null, ms: 0 };
    el.innerHTML = `<div class="hn" tabindex="-1">
      <div class="hn-edge"><button tabindex="-1" aria-label="Back">${I.back}</button><button tabindex="-1" aria-label="Forward">${I.fwd}</button><button tabindex="-1" aria-label="Refresh">${I.reload}</button>
        <div class="hn-addr">${I.lock}<span><i>https://</i><b>security.mochi.local</b>/v2/advanced-hunting</span></div></div>
      <header class="hn-top"><span class="hn-brand">Microsoft Defender</span><span class="hn-sp"></span><span class="hn-tenant">Mochi Co.</span><span class="hn-me" title="Administrator">AD</span></header>
      <div class="hn-body">
        <nav class="hn-rail" aria-label="Mochi Security Center">${[['home', 'home', 'Home'], ['alerts', 'alert', 'Alerts'], ['', 'hunt', 'Advanced hunting'], ['devices', 'desktop', 'Devices'], ['explorer', 'mail', 'Explorer (email)'], ['block', 'block', 'Tenant Allow/Block Lists']].map(([r, ic, l]) => `<button class="hn-ri${r ? '' : ' on'}" ${r ? `data-portal="${r}"` : 'aria-current="page"'} title="${l}" aria-label="${l}">${I[ic]}</button>`).join('')}</nav>
        <main class="hn-main">
          <div class="hn-ph"><h1>Advanced hunting</h1><div class="hn-tabs" role="tablist"><button role="tab" data-tab="query">Query</button><button role="tab" data-tab="actions">Action center</button></div></div>
          <div class="hn-page hn-qpage">
            <aside class="hn-side"><div class="hn-stabs" role="tablist"><button role="tab" data-side="schema">Schema</button><button role="tab" data-side="queries">Queries</button></div><div class="hn-slist"></div></aside>
            <section class="hn-work">
              <div class="hn-bar"><button class="hn-run" data-run>${I.play}<span>Run query</span></button>
                <label class="hn-range"><span>Time range</span><select data-range aria-label="Time range">${RANGES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
                <button class="hn-btn" data-new>New query</button><span class="hn-sp"></span><span class="hn-tip">Shift+Enter runs the query</span></div>
              <div class="hn-edwrap"><pre class="hn-gut" aria-hidden="true"></pre><textarea class="hn-ed" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Query editor (KQL)"></textarea></div>
              <div class="hn-res"></div>
            </section>
          </div>
          <div class="hn-page hn-apage" hidden></div>
        </main>
      </div>
      <div class="hn-dlg" hidden></div>
      <div class="hn-lock" hidden><div class="hn-lockcard">${ICON}<h2>Advanced hunting is locked</h2><p>Earn <b>Microsoft SC-200</b> at Byte Mart (the vending machine in the break room) to unlock it.</p><p class="hn-dim">Advanced hunting lets you search every email, link click, program and file in the office with KQL queries, then act on what you find.</p></div></div>
    </div>`;
    const $ = s => el.querySelector(s);
    const root = $('.hn'), ed = $('.hn-ed'), gut = $('.hn-gut'), resEl = $('.hn-res'), slist = $('.hn-slist'), apage = $('.hn-apage'), dlg = $('.hn-dlg');
    const W = () => { const w = ctx.world(); if (w && window.TOOLS) window.TOOLS.ensure(w); if (w) HN().ensure(w); return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    ed.value = DEFAULT_Q;

    // ---------- editor ----------
    const syncGut = () => { const n = ed.value.split('\n').length; gut.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); gut.scrollTop = ed.scrollTop; };
    function insert(text) {
      const a = ed.selectionStart, b = ed.selectionEnd, v = ed.value;
      ed.value = v.slice(0, a) + text + v.slice(b); ed.focus(); const p = a + text.length; ed.setSelectionRange(p, p); syncGut();
    }
    function setQuery(q) { ed.value = q; syncGut(); ed.focus(); ed.setSelectionRange(q.length, q.length); }
    const quoteVal = v => typeof v === 'number' ? String(v) : /\\/.test(String(v)) && !/"/.test(String(v)) ? `@"${v}"` : JSON.stringify(String(v));

    // ---------- run ----------
    function runQuery() {
      if (S.busy || !isOn()) return;
      S.busy = true; S.err = null; S.msg = null; S.cell = null; renderRes();
      const t0 = Date.now();
      setTimeout(() => {
        S.busy = false;
        const w = W(); if (!w) return;
        const range = (RANGES.find(r => r[0] === S.range) || RANGES[1])[2];
        const r = HN().run(w, ed.value, 'hunt', { range });
        if (r.ok) { S.res = r; S.err = null; S.stale = false; S.sel = new Set(); S.ms = 180 + (Date.now() - t0) + r.total % 230; }
        else { S.err = r; }
        if (ctx.changed) ctx.changed();
        renderSide(); renderRes();
      }, 320);
    }

    // ---------- schema and queries ----------
    function renderSide() {
      root.querySelectorAll('[data-side]').forEach(b => { b.classList.toggle('on', b.dataset.side === S.side); b.setAttribute('aria-selected', b.dataset.side === S.side); });
      if (S.side === 'schema') {
        slist.innerHTML = `<p class="hn-shint">Click a name to put it in your query.</p>` + HN().TABLES.map(t => {
          const open = !!S.open[t];
          return `<div class="hn-tbl"><div class="hn-trow"><button class="hn-tog" data-tog="${t}" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${t}">${open ? I.chevD : I.chev}</button><button class="hn-tname" data-ins="${t}" title="Insert ${t}">${I.table}<span>${t}</span></button></div>` +
            (open ? `<ul class="hn-cols">${HN().SCHEMA[t].map(([c, ty, d]) => `<li><button data-ins="${c}" title="${esc(d)}">${I.col}<span>${c}</span><em>${ty}</em></button></li>`).join('')}</ul>` : '') + '</div>';
        }).join('');
      } else {
        const w = W(), recent = (w && w.hunt && w.hunt.recent) || [];
        const groups = [...new Set(SAMPLES.map(s => s[0]))];
        slist.innerHTML = (recent.length ? `<h3>Your recent queries</h3><ul class="hn-ql">${recent.slice(0, 6).map((r, i) => `<li><button data-recent="${i}" title="${esc(r.q)}"><b>${esc(r.table)}</b><span>${esc(r.q.split('\n').filter(l => !/^\s*\/\//.test(l)).slice(1).join(' ').slice(0, 60) || '(whole table)')}</span><em>${r.n} result${r.n === 1 ? '' : 's'}</em></button></li>`).join('')}</ul>` : '') +
          groups.map(g => `<h3>${g}</h3><ul class="hn-ql">${SAMPLES.map((s, i) => s[0] === g ? `<li><button data-sample="${i}" title="${esc(s[2])}"><b>${esc(s[1])}</b><span>${esc(s[2].split('\n')[0])}</span></button></li>` : '').join('')}</ul>`).join('');
      }
    }

    // ---------- results ----------
    const kindOf = res => !res ? null : HN().emailKeys(res.cols) ? 'email' : HN().devKeys(res.cols) ? 'device' : null;
    function needText(res) {
      if (!res) return '';
      if (/^(EmailEvents|UrlClickEvents)$/.test(res.table) && !HN().emailKeys(res.cols)) return res.table === 'EmailEvents' ? 'To take actions on emails, keep NetworkMessageId and RecipientEmailAddress in your results.' : 'Clicks can\'t be deleted. To act on the emails, query EmailEvents with NetworkMessageId and RecipientEmailAddress.';
      if (/^Device/.test(res.table) && !HN().devKeys(res.cols)) return 'To take actions on devices, keep DeviceName (and SHA256 for files) in your results.';
      return '';
    }
    function cellHTML(v, ty) {
      if (ty === 'datetime') return esc(when(v));
      if (Array.isArray(v)) return `<code>${esc(JSON.stringify(v))}</code>`;
      if (v === true || v === false) return v ? 'true' : 'false';
      return esc(v);
    }
    function renderRes() {
      if (S.busy) { resEl.innerHTML = `<div class="hn-rhead"><h2>Results</h2></div><div class="hn-busy"><i></i><span>Running query...</span></div>`; return; }
      const r = S.res;
      const err = S.err ? `<div class="hn-err" role="alert"><b>${esc(S.err.err)}</b>${S.err.hint ? `<p>${esc(S.err.hint)}</p>` : ''}</div>` : '';
      const msg = S.msg ? `<div class="hn-msg ${S.msg.bad ? 'bad' : ''}" role="status">${esc(S.msg.text)}<button class="hn-x" data-msgx aria-label="Dismiss">${I.x}</button></div>` : '';
      if (!r) { resEl.innerHTML = `<div class="hn-rhead"><h2>Results</h2></div>${err}${msg}<div class="hn-empty">${I.hunt}<p>Write a query and press <b>Run query</b>.</p><p class="hn-dim">A query starts with a table, then each <code>|</code> step narrows it down. Example: <code>EmailEvents | where SenderFromDomain == "example.com"</code></p></div>`; return; }
      const kind = kindOf(r), shown = r.rows.slice(0, SHOW), need = needText(r);
      const all = shown.length > 0 && shown.every((_, i) => S.sel.has(i)), some = shown.some((_, i) => S.sel.has(i));
      const head = `<tr>${kind ? `<th class="hn-ck"><input type="checkbox" data-ckall aria-label="Select all rows" ${all ? 'checked' : ''}></th>` : ''}${r.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>`;
      const body = shown.length ? shown.map((row, i) => `<tr class="${S.sel.has(i) ? 'sel' : ''}">${kind ? `<td class="hn-ck"><input type="checkbox" data-ck="${i}" aria-label="Select row ${i + 1}" ${S.sel.has(i) ? 'checked' : ''}></td>` : ''}${r.cols.map((c, j) => `<td data-cell="${i}|${j}" class="${S.cell && S.cell.r === i && S.cell.c === j ? 'cur' : ''}" title="${esc(r.types[c] === 'datetime' ? when(row[c]) : Array.isArray(row[c]) ? JSON.stringify(row[c]) : row[c])}">${cellHTML(row[c], r.types[c])}</td>`).join('')}</tr>`).join('')
        : `<tr><td class="hn-none" colspan="${r.cols.length + (kind ? 1 : 0)}">No results. Try a wider time range, or check your filters.</td></tr>`;
      let cellbar = '';
      if (S.cell && shown[S.cell.r]) {
        const c = r.cols[S.cell.c], v = shown[S.cell.r][c], ty = r.types[c], can = ty !== 'datetime' && ty !== 'dynamic' && !Array.isArray(v);
        cellbar = `<div class="hn-cellbar"><b>${esc(c)}</b><code>${esc(ty === 'datetime' ? when(v) : v)}</code><button class="hn-btn" data-filter="in" ${can ? '' : 'disabled'}>Filter on this value</button><button class="hn-btn" data-filter="out" ${can ? '' : 'disabled'}>Exclude this value</button><button class="hn-btn" data-copy>Copy</button></div>`;
      }
      const nsel = S.sel.size;
      resEl.innerHTML = `<div class="hn-rhead"><h2>Results</h2><span class="hn-dim">${r.total.toLocaleString()} item${r.total === 1 ? '' : 's'} · ${r.table} · ${(S.ms / 1000).toFixed(2)} s</span><span class="hn-sp"></span>
          ${nsel ? `<span class="hn-nsel">${nsel} selected</span>` : ''}<button class="hn-act" data-take ${kind && nsel ? '' : 'disabled'} title="${kind ? (nsel ? 'Take actions on the selected rows' : 'Tick some rows first') : esc(need || 'These results can\'t be acted on')}">${I.bolt}<span>Take actions</span></button></div>
        ${err}${msg}${S.stale ? `<div class="hn-stale">${I.info}<span>These results are from before your last action. Run the query again to see what changed.</span></div>` : ''}
        ${need ? `<p class="hn-need">${esc(need)}</p>` : ''}${cellbar}
        <div class="hn-grid"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>
        ${r.total > SHOW ? `<p class="hn-dim hn-more">Showing the first ${SHOW} of ${r.total.toLocaleString()} results. Add a where filter or take to narrow it down.</p>` : ''}`;
      const ca = resEl.querySelector('[data-ckall]'); if (ca) ca.indeterminate = some && !all;
    }

    // ---------- take actions ----------
    function selectedRows() { return S.res ? [...S.sel].sort((a, b) => a - b).map(i => S.res.rows[i]).filter(Boolean) : []; }
    function openTake() {
      const rows = selectedRows(), kind = kindOf(S.res); if (!rows.length || !kind) return;
      if (kind === 'email') {
        const n = HN().msgsFor(W(), rows).length;
        S.dlg = { kind, rows, choice: 'soft', n };
      } else {
        const hasSha = HN().fileKeys(S.res.cols);
        const targets = []; const seen = new Set();
        for (const r of rows) { const k = r.DeviceName + '|' + (r.SHA256 || ''); if (seen.has(k)) continue; seen.add(k); targets.push({ device: r.DeviceName, sha: r.SHA256, file: r.FileName || (hasSha && (HN().findFile(W(), r.DeviceName, r.SHA256) || {}).FileName) || '' }); }
        S.dlg = { kind, rows, choice: hasSha ? 'quar' : 'iso', hasSha, targets };
      }
      renderDlg();
    }
    function renderDlg() {
      const D = S.dlg; dlg.hidden = !D; if (!D) { dlg.innerHTML = ''; return; }
      let body;
      if (D.kind === 'email') {
        body = `<p>${D.rows.length} row${D.rows.length === 1 ? '' : 's'} selected: <b>${D.n} email${D.n === 1 ? '' : 's'}</b> in ${new Set(D.rows.map(r => r.RecipientEmailAddress)).size} mailbox${new Set(D.rows.map(r => r.RecipientEmailAddress)).size === 1 ? '' : 'es'}.</p>
          <fieldset><legend>Email actions</legend>
          <label class="hn-opt"><input type="radio" name="hn-a" value="soft" checked><span><b>Soft delete</b><small>Takes the email out of the mailbox. An admin can still bring it back.</small></span></label>
          <label class="hn-opt off"><input type="radio" name="hn-a" value="hard" disabled><span><b>Hard delete</b><small>Gone for good. At Mochi Co. this needs a second admin to approve, so use Soft delete.</small></span></label></fieldset>
          <ul class="hn-tl">${D.rows.slice(0, 8).map(r => `<li>${esc(r.RecipientEmailAddress)}${r.Subject ? ` <span class="hn-dim">· ${esc(r.Subject)}</span>` : ''}</li>`).join('')}${D.rows.length > 8 ? `<li class="hn-dim">and ${D.rows.length - 8} more</li>` : ''}</ul>`;
      } else {
        body = `<p>${D.targets.length} item${D.targets.length === 1 ? '' : 's'} on ${new Set(D.targets.map(t => t.device)).size} device${new Set(D.targets.map(t => t.device)).size === 1 ? '' : 's'}.</p>
          <fieldset><legend>Choose an action</legend>
          <label class="hn-opt${D.hasSha ? '' : ' off'}"><input type="radio" name="hn-a" value="quar" ${D.choice === 'quar' ? 'checked' : ''} ${D.hasSha ? '' : 'disabled'}><span><b>Stop and quarantine file</b><small>${D.hasSha ? 'Stops the program on each device and locks the file away. The device keeps working.' : 'Needs a SHA256 column in your results.'}</small></span></label>
          <label class="hn-opt"><input type="radio" name="hn-a" value="iso" ${D.choice === 'iso' ? 'checked' : ''}><span><b>Isolate device</b><small>Cuts the whole device off the network (it still talks to Defender). Nobody can work on it until it's released.</small></span></label></fieldset>
          <ul class="hn-tl">${D.targets.slice(0, 8).map(t => `<li><b>${esc(t.device)}</b>${t.file ? ` · ${esc(t.file)}` : ''}${t.sha ? ` <code>${esc(t.sha.slice(0, 12))}...</code>` : ''}</li>`).join('')}${D.targets.length > 8 ? `<li class="hn-dim">and ${D.targets.length - 8} more</li>` : ''}</ul>`;
      }
      dlg.innerHTML = `<div class="hn-card" role="dialog" aria-modal="true" aria-labelledby="hn-dt"><div class="hn-ch"><h2 id="hn-dt">Take actions</h2><button class="hn-x" data-dlgx aria-label="Close">${I.x}</button></div>${body}
        <div class="hn-cf"><button class="hn-btn" data-dlgx>Cancel</button><button class="hn-run" data-submit>Submit</button></div></div>`;
      const sub = dlg.querySelector('[data-submit]'); if (sub) sub.focus();
    }
    function submit() {
      const D = S.dlg; if (!D) return;
      const pick = dlg.querySelector('input[name="hn-a"]:checked'); const choice = pick ? pick.value : D.choice;
      const w = W(); let text = '', bad = false;
      if (D.kind === 'email') {
        const r = HN().softDelete(w, D.rows, 'hunt');
        text = r.ok ? `Soft deleted ${r.n} email${r.n === 1 ? '' : 's'}.${r.already ? ` ${r.already} ${r.already === 1 ? 'was' : 'were'} already deleted.` : ''} See Action center.` : 'Nothing to do: those emails were already deleted.';
        bad = !r.ok;
      } else if (choice === 'quar') {
        const ok = [], no = [];
        for (const t of D.targets) { const r = HN().quarantine(w, t.device, t.sha, 'hunt'); if (r.ok) ok.push(`${r.file} on ${t.device}`); else no.push(r.msg); }
        text = (ok.length ? `Stopped and quarantined ${ok.join(', ')}.` : '') + (no.length ? ` ${no.join(' ')}` : '');
        bad = !ok.length;
      } else {
        const ok = [], no = [];
        for (const d of [...new Set(D.targets.map(t => t.device))]) { const r = HN().isolateDevice(w, d, 'hunt'); if (r.ok) ok.push(d); else no.push(r.msg); }
        text = (ok.length ? `Isolated ${ok.join(', ')} from the network. Release them in Devices when they're clean.` : '') + (no.length ? ` ${no.join(' ')}` : '');
        bad = !ok.length;
      }
      S.dlg = null; renderDlg();
      S.msg = { text: text.trim(), bad }; S.stale = !bad; S.sel = new Set();
      if (ctx.toast && !bad) ctx.toast(text.trim().split('. ')[0] + '.');
      if (ctx.changed) ctx.changed();
      renderRes(); if (S.tab === 'actions') renderActions();
    }

    // ---------- action center ----------
    function renderActions() {
      const w = W(), list = (w && w.hunt && w.hunt.actions) || [];
      apage.innerHTML = `<div class="hn-acard"><h2>Action center</h2><p class="hn-dim">Every action taken from Advanced hunting, newest first.</p>
        <div class="hn-grid"><table><thead><tr><th>Time</th><th>Action</th><th>Target</th><th>Status</th><th>Done by</th></tr></thead><tbody>${list.length ? list.map(a => `<tr><td>${esc(when(a.t))}</td><td><b>${esc(a.kind)}</b></td><td title="${esc(a.detail)}">${esc(a.target)}</td><td><span class="hn-ok">${esc(a.status)}</span></td><td>${esc(a.by)}</td></tr>`).join('') : '<tr><td colspan="5" class="hn-none">No actions yet. Select rows in your results and press Take actions.</td></tr>'}</tbody></table></div></div>`;
    }

    // ---------- render ----------
    function render() {
      const w = ctx.world(); if (!w) return;
      const on = isOn();
      $('.hn-lock').hidden = on; $('.hn-body').hidden = !on; $('.hn-top').hidden = !on;
      if (!on) { S.dlg = null; renderDlg(); return; }
      W();
      if (S.w !== w) { S.w = w; S.res = null; S.err = null; S.msg = null; S.sel = new Set(); S.cell = null; S.stale = false; S.dlg = null; renderDlg(); } // a reset or a different ticket
      root.querySelectorAll('[data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === S.tab); b.setAttribute('aria-selected', b.dataset.tab === S.tab); });
      $('.hn-qpage').hidden = S.tab !== 'query'; apage.hidden = S.tab !== 'actions';
      $('[data-range]').value = S.range;
      syncGut(); renderSide(); renderRes(); if (S.tab === 'actions') renderActions();
    }

    // ---------- events ----------
    root.addEventListener('click', e => {
      const t = e.target;
      if (dlg.contains(t)) {
        if (t.closest('[data-dlgx]')) { S.dlg = null; renderDlg(); return; }
        if (t.closest('[data-submit]')) return submit();
        if (t === dlg) { S.dlg = null; renderDlg(); }
        return;
      }
      const tb = t.closest('[data-tab]'); if (tb) { S.tab = tb.dataset.tab; render(); return; }
      const sd = t.closest('[data-side]'); if (sd) { S.side = sd.dataset.side; renderSide(); return; }
      const pt = t.closest('[data-portal]'); if (pt) { ctx.open('portal', pt.dataset.portal); return; }
      const tg = t.closest('[data-tog]'); if (tg) { S.open[tg.dataset.tog] = !S.open[tg.dataset.tog]; renderSide(); return; }
      const ins = t.closest('[data-ins]'); if (ins) {
        const v = ins.dataset.ins;
        if (HN().SCHEMA[v] && (!ed.value.trim() || ed.value === DEFAULT_Q)) setQuery(v + '\n| ');
        else insert(v);
        return;
      }
      const sm = t.closest('[data-sample]'); if (sm) { setQuery(SAMPLES[+sm.dataset.sample][2]); return; }
      const rc = t.closest('[data-recent]'); if (rc) { const w = W(); const r = w.hunt.recent[+rc.dataset.recent]; if (r) { setQuery(r.q); } return; }
      if (t.closest('[data-run]')) return runQuery();
      if (t.closest('[data-new]')) { setQuery(''); S.res = null; S.err = null; S.msg = null; S.cell = null; renderRes(); return; }
      if (t.closest('[data-msgx]')) { S.msg = null; renderRes(); return; }
      if (t.closest('[data-take]')) return openTake();
      const fl = t.closest('[data-filter]'); if (fl && S.cell && S.res) {
        const c = S.res.cols[S.cell.c], v = S.res.rows[S.cell.r][c];
        const q = ed.value.replace(/\s+$/, '');
        setQuery(`${q}\n| where ${c} ${fl.dataset.filter === 'in' ? '==' : '!='} ${quoteVal(v)}`);
        S.msg = { text: 'Added a filter at the end of your query. Press Run query.' }; renderRes(); return;
      }
      if (t.closest('[data-copy]') && S.cell && S.res) {
        const v = S.res.rows[S.cell.r][S.res.cols[S.cell.c]];
        try { navigator.clipboard.writeText(String(v)); if (ctx.toast) ctx.toast('Copied!'); } catch (er) { /* clipboard not allowed */ }
        return;
      }
      const ck = t.closest('[data-ck]'); if (ck) { const i = +ck.dataset.ck; if (S.sel.has(i)) S.sel.delete(i); else S.sel.add(i); renderRes(); return; }
      if (t.closest('[data-ckall]')) { const n = Math.min(SHOW, S.res ? S.res.rows.length : 0); const all = S.sel.size >= n; S.sel = new Set(all ? [] : Array.from({ length: n }, (_, i) => i)); renderRes(); return; }
      const cell = t.closest('[data-cell]'); if (cell) { const [r, c] = cell.dataset.cell.split('|').map(Number); S.cell = S.cell && S.cell.r === r && S.cell.c === c ? null : { r, c }; renderRes(); }
    });
    root.addEventListener('change', e => { if (e.target.matches('[data-range]')) S.range = e.target.value; });
    ed.addEventListener('input', () => { syncGut(); });
    ed.addEventListener('scroll', () => { gut.scrollTop = ed.scrollTop; });
    ed.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.shiftKey || e.ctrlKey)) { e.preventDefault(); runQuery(); return; }
      if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); insert('  '); }
    });
    root.addEventListener('keydown', e => { if (e.key === 'Escape' && S.dlg) { e.stopPropagation(); S.dlg = null; renderDlg(); } });
    render();
    return {
      render,
      closeDialogs() { if (S.dlg) { S.dlg = null; renderDlg(); } },
      onOpen(arg) {
        if (arg === 'query' || arg === 'actions') S.tab = arg;
        else if (arg && /\S/.test(arg)) { S.tab = 'query'; ed.value = String(arg); }
        render(); if (S.tab === 'query' && isOn()) setTimeout(() => ed.focus(), 30); else root.focus({ preventScroll: true });
      },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.hunt = {
    title: 'Advanced hunting - Microsoft Defender', short: 'Advanced hunting', icon: ICON, size: [0.9, 0.9], kind: 'Website',
    keywords: ['advanced hunting', 'hunting', 'hunt', 'kql', 'kusto', 'query', 'defender', 'xdr', 'sentinel', 'threat hunting', 'sc-200', 'soc'],
    desktop: true, hidden: false, mount,
  };
})();
