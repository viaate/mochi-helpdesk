// intel.js (app): Threat Intelligence on DC01, unlocked by CompTIA CySA+. Looks like a mix of Microsoft Defender Threat Intelligence
// and a VirusTotal-style lookup page. The data and every change live in window.INTEL (js/intel.js).
// It only looks things up and adds Defender custom indicators (block / warn / audit / allow). It never contacts or scans anything.
// onOpen(arg): 'lookup' | 'bulletins' | 'indicators' | any other text = look that value up.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="21" cy="21" r="16" fill="#5a3aa6"/><path d="M5 21h32M21 5c-5 5-5 27 0 32M21 5c5 5 5 27 0 32" fill="none" stroke="#c9b6ff" stroke-width="1.8"/>
    <circle cx="21" cy="21" r="16" fill="none" stroke="#3b2378" stroke-width="2"/><circle cx="33" cy="33" r="8" fill="#fff" stroke="#3b2378" stroke-width="3"/><path d="M39 39l5.5 5.5" stroke="#3b2378" stroke-width="4" stroke-linecap="round"/><circle cx="33" cy="33" r="3" fill="#ff5f8f"/></svg>`;
  const I = () => window.INTEL;
  const REPCLS = { Malicious: 'bad', Suspicious: 'sus', Clean: 'ok', Unknown: 'unk' };
  const ago = d => d == null ? '-' : d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? `${d} days ago` : d < 730 ? `${Math.round(d / 30)} months ago` : `${Math.round(d / 365)} years ago`;
  const tm = t => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
  const isHash = v => /^[0-9a-f]{64}$/.test(v);

  function mount(el, ctx) {
    const S = { page: 'lookup', q: '', res: null, err: null, bul: null, form: null, w: null };
    el.innerHTML = `<div class="ti" tabindex="-1">
      <header class="ti-top"><span class="ti-logo">${ICON}</span><div class="ti-ttl"><b>Threat Intelligence</b><small>Mochi Co. · Microsoft Defender custom indicators</small></div><span class="ti-sp"></span><span class="ti-lic">License: CySA+ analyst</span></header>
      <div class="ti-body"><nav class="ti-nav">${[['lookup', 'Look up'], ['bulletins', 'Bulletins'], ['indicators', 'Indicators']].map(([k, l]) => `<button data-page="${k}">${l}<span class="ti-badge" data-badge="${k}" hidden></span></button>`).join('')}
        <p class="ti-navnote">Look before you block. Shared lists get things wrong.</p></nav><main class="ti-main"></main></div>
      <div class="ti-lock" hidden><div class="ti-lockcard">${ICON}<h2>Threat Intelligence is locked</h2><p>Earn <b>CompTIA CySA+</b> at Byte Mart (the vending machine in the break room) to unlock it.</p><p class="ti-dim">Analysts look up suspicious IP addresses, domains and files to see who owns them and who else has seen them, then block the bad ones on every PC at once.</p></div></div>
    </div>`;
    const root = el.querySelector('.ti'), main = root.querySelector('.ti-main');
    const W = () => { const w = ctx.world(); if (w) I().ensure(w); return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const changed = () => { if (ctx.changed) ctx.changed(); };
    const rep = r => `<span class="ti-rep ${REPCLS[r] || 'unk'}">${esc(r)}</span>`;
    const val = v => isHash(v) ? `<span class="ti-mono ti-hash" title="${esc(v)}">${esc(v)}</span>` : `<span class="ti-mono">${esc(v)}</span>`;

    // ---------- actions ----------
    function lookup(q) {
      const w = W(); if (!w) return;
      S.q = String(q || '').trim(); S.err = null; S.res = null;
      if (!S.q) { render(); return; }
      const r = I().lookup(w, S.q, 'gui');
      if (r.error) S.err = r; else { S.res = r; S.q = r.value; }
      S.page = 'lookup';
      changed(); render();
    }
    function openIndicators() { S.page = 'indicators'; I().readIndicators(W(), 'gui'); changed(); }
    function startForm(v, type) {
      const t = type || I().typeOf(I().norm(v || '')) || 'ip';
      const typ = I().ACTIONS[t] ? t : 'ip';
      const nm = isHash(v || '') ? I().nameOfHash(v) : '';
      S.form = { type: typ, value: v || '', action: I().ACTIONS[typ][0], title: v ? `Block ${nm || v}` : '', desc: '', err: '' };
      openIndicators();
    }
    function saveForm() {
      const f = S.form; if (!f) return;
      const r = I().indicatorAdd(W(), f, 'gui');
      if (r.error) { f.err = r.error; render(); return; }
      S.form = null; changed(); render();
      if (ctx.toast) ctx.toast(`Indicator saved: ${r.ind.action} ${I().short(r.ind.value)}. Defender sends it to every device in a few minutes.`);
    }

    // ---------- pages ----------
    function lookupHTML(w) {
      const search = `<section class="ti-card ti-search"><h2>Look up an indicator</h2>
        <div class="ti-sbox"><input class="ti-in" data-q value="${esc(S.q)}" placeholder="IP address, domain, URL or SHA-256 hash" spellcheck="false" autocomplete="off" aria-label="Indicator to look up"><button class="ti-go" data-look>Look up</button></div>
        <p class="ti-dim small">Defanged values work too: <code>203.0.113[.]66</code> or <code>hxxp://example[.]com</code>. Looking something up never contacts it.</p></section>`;
      let body = '';
      if (S.err) {
        const e = S.err;
        body = e.error === 'file' ? `<section class="ti-card ti-warnbox"><h3>That's a file name</h3><p>File names are easy to fake: anyone can rename a file. Look up the file's <b>SHA-256 hash</b> instead. It only matches that exact file.</p>${e.hashes.length ? `<p>Hashes seen with the name <b>${esc(e.value)}</b>:</p><ul class="ti-rel">${e.hashes.map(h => `<li><button class="ti-lnk" data-lookup="${esc(h)}">${val(h)}</button></li>`).join('')}</ul>` : '<p class="ti-dim">Nobody has reported a file with that name.</p>'}</section>`
          : e.error === 'oldhash' ? `<section class="ti-card ti-warnbox"><h3>That's an MD5 or SHA-1 hash</h3><p>Those are old hash types. Defender custom indicators and this database use <b>SHA-256</b>: 64 letters and numbers.</p></section>`
            : e.error === 'empty' ? '' : `<section class="ti-card ti-warnbox"><h3>Couldn't read "${esc(e.value)}"</h3><p>Try an IP address like <code>203.0.113.66</code>, a domain like <code>example.com</code>, or a 64-character SHA-256 hash.</p></section>`;
      } else if (S.res) body = resultHTML(w, S.res);
      const recent = w.intel.lookups.length ? `<section class="ti-card"><h3>Recent lookups</h3><ul class="ti-recent">${w.intel.lookups.map(x => `<li><button class="ti-lnk" data-lookup="${esc(x.value)}">${rep(x.rep)} ${val(I().short(x.value))}</button><span class="ti-dim small">${tm(x.t)}</span></li>`).join('')}</ul></section>` : '';
      return search + body + recent;
    }
    function resultHTML(w, r) {
      const ind = I().indicator(w, r.value);
      const det = [['Type', I().TYPE_NAME[r.type] || r.type], ['Category', r.cat], [r.type === 'hash' ? 'Names' : 'Owner', r.owner], r.country ? ['Where', r.country] : null, r.detections ? ['Detections', r.detections] : null, r.size ? ['Size', r.size] : null,
        ['First seen', ago(r.first)], ['Last seen', ago(r.last)]].filter(Boolean);
      const seen = r.seen && r.seen.length ? `<ul class="ti-seen">${r.seen.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="ti-dim">Not seen in our Security log, email or firewall.</p>';
      const rel = r.related && r.related.length ? `<h4>Related indicators</h4><ul class="ti-rel">${r.related.map(v => { const x = I().info(v); return `<li><button class="ti-lnk" data-lookup="${esc(v)}">${rep(x ? x.rep : 'Unknown')} ${val(I().short(v))}</button></li>`; }).join('')}</ul>` : '';
      const act = ind ? `<div class="ti-has">Custom indicator: <b>${esc(ind.action)}</b> <button class="ti-btn" data-page="indicators">Open Indicators</button></div>`
        : r.type === 'ip' && /^Private/.test(r.cat) ? '' : `<button class="ti-go" data-add="${esc(r.value)}" data-type="${r.type}">Add indicator</button>${r.rep === 'Clean' ? '<span class="ti-dim small">This one is Clean. It usually doesn&#39;t need an indicator.</span>' : ''}`;
      return `<section class="ti-card ti-res ${REPCLS[r.rep] || 'unk'}"><div class="ti-rhead"><div class="ti-rv">${val(r.value)}<span class="ti-dim small">${esc(I().TYPE_NAME[r.type] || '')}</span></div><div class="ti-score">${rep(r.rep)}${r.score != null ? `<small>${r.score}/100</small>` : ''}</div></div>
        ${r.tags && r.tags.length ? `<p class="ti-tags">${r.tags.map(t => `<span>${esc(t)}</span>`).join('')}</p>` : ''}
        <dl class="ti-dl">${det.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v || '-')}</dd>`).join('')}</dl>
        <h4>Analyst note</h4><p>${esc(r.note)}</p>
        <h4>Seen in our network</h4>${seen}${rel}
        <div class="ti-row">${act}</div></section>`;
    }
    function bulletinsHTML(w) {
      const b = S.bul && w.intel.bulletins.find(x => x.id === S.bul);
      if (b) {
        return `<div class="ti-rhead2"><button class="ti-btn" data-bul="">Back to bulletins</button></div>
          <section class="ti-card ti-bul"><p class="ti-dim small">${esc(b.from)} · ${tm(b.t)} · <span class="ti-sev ${b.sev === 'High' ? 'hi' : ''}">${esc(b.sev)}</span></p><h2>${esc(b.title)}</h2>${b.body.map(p => `<p>${esc(p)}</p>`).join('')}
          ${b.iocs.length ? `<h3>Indicators (${b.iocs.length})</h3><div class="ti-tblwrap"><table class="ti-tbl"><thead><tr><th>Indicator</th><th>Type</th><th>The bulletin says</th><th></th></tr></thead><tbody>${b.iocs.map(x => {
            const ind = I().indicator(w, x.value), seen = w.intel.lookups.some(l => l.value === x.value);
            return `<tr><td class="ti-mono ti-wrap">${esc(x.show)}</td><td>${esc(I().TYPE_NAME[x.type])}</td><td>${esc(x.role)}</td><td class="ti-nowrap"><button class="ti-btn" data-lookup="${esc(x.value)}">Look up</button>${seen ? ' <span class="ti-dim small">looked up</span>' : ''}${ind ? ` <span class="ti-act">${esc(ind.action)}</span>` : ''}</td></tr>`;
          }).join('')}</tbody></table></div>` : ''}</section>`;
      }
      return `<h2 class="ti-h">Threat bulletins</h2><p class="ti-dim">Warnings shared by the Bakery-ISAC (bakeries sharing threat info) and by Kiwi.</p>
        <div class="ti-bullist">${w.intel.bulletins.map(x => `<button class="ti-bitem${x.unread ? ' unread' : ''}" data-bul="${esc(x.id)}"><span class="ti-sev ${x.sev === 'High' ? 'hi' : ''}">${esc(x.sev)}</span><b>${esc(x.title)}</b><span class="ti-dim small">${esc(x.from)} · ${tm(x.t)}${x.iocs.length ? ` · ${x.iocs.length} indicators` : ''}</span></button>`).join('')}</div>`;
    }
    function formHTML() {
      const f = S.form, acts = I().ACTIONS[f.type];
      return `<section class="ti-card ti-form"><h3>Add indicator</h3>
        <div class="ti-grid"><label for="ti-ft">Type</label><select id="ti-ft" data-f="type">${Object.keys(I().TYPE_NAME).map(k => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${esc(I().TYPE_NAME[k])}</option>`).join('')}</select>
        <label for="ti-fv">Value</label><input id="ti-fv" class="ti-in" data-f="value" value="${esc(f.value)}" spellcheck="false" autocomplete="off" placeholder="${f.type === 'ip' ? '203.0.113.66' : f.type === 'domain' ? 'example.com' : '64-character SHA-256 hash'}">
        <label for="ti-fa">Action</label><select id="ti-fa" data-f="action">${acts.map(a => `<option ${f.action === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <label for="ti-fn">Title</label><input id="ti-fn" class="ti-in" data-f="title" value="${esc(f.title)}" autocomplete="off">
        <label for="ti-fd">Description</label><input id="ti-fd" class="ti-in" data-f="desc" value="${esc(f.desc)}" autocomplete="off" placeholder="Optional: why you added it"></div>
        <p class="ti-dim small">${f.type === 'hash' ? '<b>Block and remediate</b> stops the file from running and quarantines it wherever Defender finds it.' : '<b>Block execution</b> stops every device from connecting to it. <b>Warn</b> lets people click through, <b>Audit</b> only logs it, <b>Allow</b> marks it as known good.'}</p>
        ${f.err ? `<p class="ti-err">${esc(f.err)}</p>` : ''}<div class="ti-row"><button class="ti-go" data-save>Save</button><button class="ti-btn" data-cancel>Cancel</button></div></section>`;
    }
    function indicatorsHTML(w) {
      const l = w.intel.indicators;
      const rows = l.map(i => `<tr><td class="ti-mono ti-wrap" title="${esc(i.value)}">${esc(I().short(i.value))}</td><td>${esc(I().TYPE_NAME[i.type])}</td><td><span class="ti-act ${I().blocks(i.action) ? 'blk' : ''}">${esc(i.action)}</span></td><td>${esc(i.title)}</td><td class="ti-nowrap">${tm(i.created)}</td><td><button class="ti-btn ti-del" data-del="${esc(i.value)}" aria-label="Delete indicator ${esc(i.value)}">Delete</button></td></tr>`).join('');
      return `<div class="ti-rhead2"><div><h2 class="ti-h">Indicators</h2><p class="ti-dim">Custom indicators for Microsoft Defender. Every PC, laptop and server with Defender follows them.</p></div>
          <div class="ti-row"><button class="ti-btn" data-refresh>Refresh</button>${S.form ? '' : '<button class="ti-go" data-add="">Add indicator</button>'}</div></div>
        ${S.form ? formHTML() : ''}
        <div class="ti-tblwrap"><table class="ti-tbl"><thead><tr><th>Value</th><th>Type</th><th>Action</th><th>Title</th><th>Created</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="ti-dim">No custom indicators yet.</td></tr>'}</tbody></table></div>`;
    }

    // ---------- render ----------
    function render() {
      const w = ctx.world(); if (!w) return;
      I().ensure(w);
      const on = isOn();
      root.querySelector('.ti-lock').hidden = on;
      root.querySelector('.ti-top').hidden = !on; root.querySelector('.ti-body').hidden = !on;
      if (!on) return;
      if (S.w !== w) { S.w = w; S.res = null; S.err = null; S.form = null; S.bul = null; } // a reset or a different ticket
      if (S.res) { const fresh = I().info(S.res.value); if (fresh) S.res = Object.assign(fresh, { seen: I().seenIn(w, S.res.value) }); }
      root.querySelectorAll('.ti-nav [data-page]').forEach(b => b.classList.toggle('on', b.dataset.page === S.page));
      const unread = w.intel.bulletins.filter(b => b.unread).length, bb = root.querySelector('[data-badge="bulletins"]');
      bb.hidden = !unread; bb.textContent = unread;
      const ib = root.querySelector('[data-badge="indicators"]'); ib.hidden = !w.intel.indicators.length; ib.textContent = w.intel.indicators.length;
      const ae = document.activeElement, keep = ae && root.contains(ae) && ae.matches && ae.matches('input[data-q], input[data-f]') ? (ae.dataset.f || 'q') : null;
      const caret = keep ? ae.selectionStart : null;
      main.innerHTML = S.page === 'bulletins' ? bulletinsHTML(w) : S.page === 'indicators' ? indicatorsHTML(w) : lookupHTML(w);
      if (keep) { const i = main.querySelector(keep === 'q' ? 'input[data-q]' : `input[data-f="${keep}"]`); if (i) { i.focus(); try { i.setSelectionRange(caret, caret); } catch (e) { } } }
    }
    root.addEventListener('click', e => {
      const t = e.target;
      const pg = t.closest('[data-page]');
      if (pg) { e.preventDefault(); const p = pg.dataset.page; if (p === 'indicators') openIndicators(); else S.page = p; if (p === 'bulletins') S.bul = null; render(); return; }
      if (t.closest('[data-look]')) { const i = main.querySelector('input[data-q]'); lookup(i ? i.value : S.q); return; }
      const lk = t.closest('[data-lookup]'); if (lk) { lookup(lk.dataset.lookup); return; }
      const bl = t.closest('[data-bul]'); if (bl) { S.bul = bl.dataset.bul || null; if (S.bul) { I().readBulletin(W(), S.bul, 'gui'); changed(); } render(); return; }
      const ad = t.closest('[data-add]'); if (ad) { startForm(ad.dataset.add, ad.dataset.type); render(); const v = main.querySelector(ad.dataset.add ? '#ti-fn' : '#ti-fv'); if (v) v.focus(); return; }
      if (t.closest('[data-save]')) { saveForm(); return; }
      if (t.closest('[data-cancel]')) { S.form = null; render(); return; }
      if (t.closest('[data-refresh]')) { openIndicators(); render(); if (ctx.toast) ctx.toast(`${W().intel.indicators.length} custom indicator(s).`); return; }
      const dl = t.closest('[data-del]'); if (dl) { if (I().indicatorRemove(W(), dl.dataset.del, 'gui')) { changed(); render(); } }
    });
    root.addEventListener('input', e => {
      const t = e.target;
      if (t.matches('input[data-q]')) S.q = t.value;
      else if (S.form && t.matches('input[data-f]')) S.form[t.dataset.f] = t.value;
    });
    root.addEventListener('change', e => {
      const t = e.target;
      if (S.form && t.matches('select[data-f]')) {
        S.form[t.dataset.f] = t.value;
        if (t.dataset.f === 'type') S.form.action = I().ACTIONS[t.value][0];
        S.form.err = ''; render();
      }
    });
    root.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      if (e.target.matches('input[data-q]')) { e.preventDefault(); lookup(e.target.value); }
      else if (e.target.matches('input[data-f]')) { e.preventDefault(); saveForm(); }
    });
    render();
    return {
      render,
      closeDialogs() { },
      onOpen(arg) {
        if (arg === 'indicators') openIndicators();
        else if (arg === 'lookup' || arg === 'bulletins') S.page = arg;
        else if (arg) { lookup(arg); }
        render(); root.focus({ preventScroll: true });
      },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.intel = {
    title: 'Threat Intelligence', short: 'Threat Intel', icon: ICON, size: [0.84, 0.86], kind: 'App',
    keywords: ['threat', 'intel', 'intelligence', 'ioc', 'indicator', 'indicators', 'lookup', 'reputation', 'virustotal', 'mdti', 'hash', 'bulletin', 'isac', 'cysa', 'block'],
    desktop: true, hidden: false, mount,
  };
})();
