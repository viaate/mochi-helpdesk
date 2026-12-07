// wifi.js: Wi-Fi Analyzer on DC01 (unlocked by CompTIA Network+). The screen for TOOLS' wi-fi model (js/tools.js).
// Like a real wireless controller plus an analyzer: which networks each of our access points hears, a channel graph,
// our access points' channels, and rogue access point alerts. It only listens and changes OUR access points.
// onOpen(arg): 'nets' | 'chan' | 'aps' | 'set'.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="4" y="6" width="40" height="36" rx="7" fill="#0f6cbd"/><rect x="4" y="6" width="40" height="15" rx="7" fill="#fff" opacity=".12"/>
    <path d="M10 34c3-9 6-14 8-14s5 9 7 9 4-14 7-14 4 10 6 19" fill="none" stroke="#9fe3ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M17 19.5a10 10 0 0114 0M20.5 23a5 5 0 017 0" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="24" cy="26.6" r="1.9" fill="#fff"/></svg>`;
  const T = () => window.TOOLS;
  const CLS = { ours: ['Mochi Co.', 'ours'], friendly: ['Friendly', 'friendly'], rogue: ['Rogue', 'rogue'], null: ['Unclassified', 'uncl'] };
  const clsOf = r => CLS[r.ours ? 'ours' : r.cls || 'null'];
  const bars = rssi => { const n = rssi == null ? 0 : rssi >= -55 ? 4 : rssi >= -67 ? 3 : rssi >= -75 ? 2 : 1; return `<span class="wa-bars" title="${rssi == null ? '' : rssi + ' dBm'}">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'on' : ''}" style="height:${3 + i * 3}px"></i>`).join('')}</span>`; };
  const LOCK = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="7" rx="1.2" fill="currentColor"/><path d="M5.5 7V5.2a2.5 2.5 0 015 0V7" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';

  function mount(el, ctx) {
    const S = { tab: 'nets', band: '2.4', from: 'ap2', sel: null, scanning: false, scannedFor: null };
    el.innerHTML = `<div class="wa" tabindex="-1">
      <header class="wa-top"><span class="wa-logo">${ICON}</span><div class="wa-ttl"><b>Wi-Fi Analyzer</b><small>Mochi Co. wireless controller</small></div>
        <label class="wa-from">Listening from <select class="wa-sel"></select></label>
        <div class="wa-band" role="tablist"><button data-band="2.4" role="tab">2.4 GHz</button><button data-band="5" role="tab">5 GHz</button></div>
        <button class="wa-scan" data-scan>Scan</button></header>
      <div class="wa-alert" hidden></div>
      <nav class="wa-tabs" role="tablist">${[['nets', 'Networks'], ['chan', 'Channels'], ['aps', 'Access points'], ['set', 'Settings']].map(([k, l]) => `<button data-tab="${k}" role="tab">${l}</button>`).join('')}</nav>
      <main class="wa-main"></main>
      <footer class="wa-foot"></footer>
      <div class="wa-lock" hidden><div class="wa-lockcard">${ICON}<h2>Wi-Fi Analyzer is locked</h2><p>Earn <b>CompTIA Network+</b> at Byte Mart (the vending machine in the break room) to unlock it.</p><p class="wa-dim">Network+ covers how Wi-Fi really works: channels, bands, signal strength and security.</p></div></div>
    </div>`;
    const root = el.querySelector('.wa'), main = root.querySelector('.wa-main'), sel = root.querySelector('.wa-sel'), foot = root.querySelector('.wa-foot'), alertBox = root.querySelector('.wa-alert');
    const W = () => { const w = ctx.world(); if (w) T().ensure(w); return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const apName = id => { const a = T().apById(W(), id); return a ? a.name : id; };
    const scanned = () => S.scannedFor === W() && W().wifi.lastScan > 0;

    function doScan() {
      if (S.scanning) return;
      S.scanning = true; render();
      const chs = S.band === '2.4' ? T().CH24 : T().CH5; let k = 0;
      const tick = setInterval(() => { const b = root.querySelector('.wa-scan'); if (b) b.textContent = `Listening... ch ${chs[k++ % chs.length]}`; }, 110);
      setTimeout(() => {
        clearInterval(tick); S.scanning = false;
        const w = W(); if (!w) return;
        T().wifiScan(w, S.from, 'wifi'); S.scannedFor = w;
        if (ctx.changed) ctx.changed();
        render();
      }, 1300);
    }
    function heardNow() {
      const w = W();
      return T().heard(w, S.from).filter(r => r.band === S.band).sort((a, b) => (b.rssi == null ? 1 : b.rssi) - (a.rssi == null ? 1 : a.rssi));
    }
    // ---------- tabs ----------
    function netsHTML() {
      if (!scanned()) return `<div class="wa-empty"><p>Press <b>Scan</b> to listen for Wi-Fi networks from <b>${esc(apName(S.from))}</b>.</p><p class="wa-dim">Every access point hears the networks near it. Pick a different one in <b>Listening from</b> to hear another part of the office.</p></div>`;
      const w = W(), list = heardNow();
      const row = r => { const c = clsOf(r); return `<tr data-id="${esc(r.id)}" class="${S.sel === r.id ? 'sel' : ''}${r.ours && r.ap.id === S.from ? ' self' : ''}">
        <td>${r.rssi == null ? '<span class="wa-dim">this AP</span>' : `${bars(r.rssi)}<span class="wa-db">${r.rssi}</span>`}</td>
        <td class="wa-ssid">${r.sec === 'Open' ? '<span class="wa-open">Open</span>' : `<span class="wa-lk">${LOCK}</span>`}<b>${esc(r.ssid || '(hidden)')}</b>${r.also ? `<small> + ${esc(r.also)}</small>` : ''}</td>
        <td class="wa-mono">${esc(r.mac)}</td><td>${esc(r.vendor)}</td><td>${r.ch}</td><td>${esc(r.sec)}</td><td><span class="wa-pill ${c[1]}">${c[0]}</span></td></tr>`; };
      const r = S.sel ? T().radios(w).find(x => x.id === S.sel && x.band === S.band) : null;
      return `<div class="wa-tblwrap"><table class="wa-tbl wa-nets"><thead><tr><th>Signal (dBm)</th><th>Network (SSID)</th><th>BSSID</th><th>Vendor</th><th>Channel</th><th>Security</th><th>Type</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>
        ${r ? detailHTML(r) : '<p class="wa-hint">Click a network to see where it is and to classify it.</p>'}`;
    }
    function detailHTML(r) {
      const w = W(), c = clsOf(r), loud = T().loudest(w, r), here = T().rssiAt(r, S.from);
      return `<section class="wa-det"><h3>${esc(r.ssid)} <span class="wa-pill ${c[1]}">${c[0]}</span></h3>
        <dl><div><dt>BSSID</dt><dd class="wa-mono">${esc(r.mac)}</dd></div><div><dt>Vendor</dt><dd>${esc(r.vendor)}</dd></div><div><dt>Band, channel</dt><dd>${r.band} GHz, channel ${r.ch}</dd></div>
        <div><dt>Security</dt><dd>${r.sec === 'Open' ? '<b class="wa-bad">Open: no password, no encryption</b>' : esc(r.sec)}</dd></div>
        <div><dt>Signal at ${esc(apName(S.from))}</dt><dd>${here == null ? '(this is the access point you\'re listening from)' : here + ' dBm'}</dd></div>
        <div><dt>Loudest at</dt><dd>${loud ? `<b>${esc(loud.ap.name)}</b> (${esc(loud.ap.room)}), ${loud.rssi} dBm` : '-'}</dd></div></dl>
        ${r.ours ? `<p class="wa-dim">One of our access points (${esc(r.ap.name)}, ${esc(r.ap.room)}). Change its channel in <a href="#" data-tab="aps">Access points</a>.</p>`
          : `${r.cls === 'friendly' && r.about ? `<p class="wa-dim">${esc(r.about)}</p>` : ''}<div class="wa-cls"><span>Classify:</span><button data-cls="friendly" class="${r.cls === 'friendly' ? 'on' : ''}">Mark as Friendly</button><button data-cls="rogue" class="${r.cls === 'rogue' ? 'on' : ''}">Mark as Rogue</button><button data-cls="" class="${!r.cls ? 'on' : ''}">Unclassified</button></div>
            <p class="wa-dim small">Friendly = known and harmless (neighbors, coworkers' phones). Rogue = an access point that shouldn't be here. Marking only labels it: the controller never attacks anything.</p>`}</section>`;
    }
    function chanHTML() {
      if (!scanned()) return `<div class="wa-empty"><p>Press <b>Scan</b> first. The graph shows every network ${esc(apName(S.from))} can hear.</p></div>`;
      const w = W(), list = heardNow(), me = T().apById(w, S.from);
      const W0 = 640, H0 = 250, L = 40, R = 14, TOP = 14, B = 32;
      const is24 = S.band === '2.4', chs = is24 ? T().CH24 : T().CH5;
      const xOf = ch => is24 ? L + (ch + 1) / 14 * (W0 - L - R) : L + (chs.indexOf(ch) + 1) / (chs.length + 1) * (W0 - L - R);
      const yOf = db => TOP + (-30 - db) / 70 * (H0 - TOP - B);
      const half = is24 ? (W0 - L - R) / 14 * 2.2 : (W0 - L - R) / (chs.length + 1) * 0.42;
      const col = r => r.ours ? '#c2417a' : r.cls === 'rogue' ? '#d13438' : !r.cls ? '#ca5010' : '#5b7aa0';
      const hill = r => { const x = xOf(r.ch), y = yOf(r.rssi), b = yOf(-100); return `<path d="M${(x - half).toFixed(1)} ${b} C${(x - half * .45).toFixed(1)} ${b} ${(x - half * .5).toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)} S${(x + half * .45).toFixed(1)} ${b} ${(x + half).toFixed(1)} ${b}" fill="${col(r)}" fill-opacity=".14" stroke="${col(r)}" stroke-width="1.8"/>
        <text x="${x.toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="${col(r)}">${esc(r.ours ? r.ap.name : r.ssid)}</text>`; };
      const mine = me && (is24 ? me.ch24 : me.on5 ? me.ch5 : null);
      const band = mine == null ? '' : `<rect x="${(xOf(mine) - half).toFixed(1)}" y="${TOP}" width="${(half * 2).toFixed(1)}" height="${H0 - TOP - B}" fill="#0f6cbd" fill-opacity=".07"/><text x="${xOf(mine).toFixed(1)}" y="${TOP + 12}" text-anchor="middle" class="wa-here">${esc(me.name)} is here (ch ${mine})</text>`;
      const grid = [-40, -50, -60, -70, -80, -90].map(db => `<line x1="${L}" x2="${W0 - R}" y1="${yOf(db)}" y2="${yOf(db)}" stroke="#e5e5e5"/><text x="${L - 6}" y="${yOf(db) + 4}" text-anchor="end" class="wa-ax">${db}</text>`).join('');
      const ticks = chs.map(c => `<text x="${xOf(c)}" y="${H0 - 12}" text-anchor="middle" class="wa-ax${is24 && [1, 6, 11].includes(c) ? ' strong' : ''}">${c}</text>`).join('');
      const heardList = list.filter(r => r.rssi != null);
      return `<div class="wa-graph"><svg viewBox="0 0 ${W0} ${H0}" role="img" aria-label="Channel graph">${grid}${band}${heardList.map(hill).join('')}${ticks}<text x="${W0 - R}" y="${H0 - 1}" text-anchor="end" class="wa-ax">channel</text><text x="4" y="${TOP - 2}" class="wa-ax">dBm</text></svg></div>
        <p class="wa-legend"><span style="--c:#c2417a">Mochi Co.</span><span style="--c:#5b7aa0">Friendly</span><span style="--c:#ca5010">Unclassified</span><span style="--c:#d13438">Rogue</span></p>
        <p class="wa-hint">${is24 ? 'Each 2.4 GHz network is about 5 channels wide. Hills that overlap garble each other. Only channels <b>1, 6 and 11</b> stay clear of each other.' : '5 GHz has lots of channels, and they don\'t overlap. Neighbors only matter when they\'re on the very same channel.'}</p>`;
    }
    function apsHTML() {
      const w = W();
      const opt = (list, v) => list.map(c => `<option value="${c}" ${c === v ? 'selected' : ''}>${c}</option>`).join('');
      return `<div class="wa-tblwrap"><table class="wa-tbl wa-aps"><thead><tr><th>Access point</th><th>Room</th><th>2.4 GHz channel</th><th>5 GHz</th><th>Clients</th><th>Airtime</th><th>Status</th></tr></thead><tbody>${w.wifi.aps.map(a => {
        const h = T().apHealth(w, a), cl = T().clientsOf(a);
        return `<tr data-ap="${a.id}"><td><b>${esc(a.name)}</b><br><small class="wa-mono">${esc(a.mac)}</small></td><td>${esc(a.room)}</td>
          <td><select data-k="ch24" aria-label="${esc(a.name)} 2.4 GHz channel">${opt(T().CH24, a.ch24)}</select></td>
          <td class="wa-5"><label><input type="checkbox" data-k="on5" ${a.on5 ? 'checked' : ''}> On</label><select data-k="ch5" ${a.on5 ? '' : 'disabled'} aria-label="${esc(a.name)} 5 GHz channel">${opt(T().CH5, a.ch5)}</select></td>
          <td>${cl[0]} on 2.4 · ${cl[1]} on 5</td><td><span class="wa-air"><i style="width:${h.air}%" class="${h.air > 60 ? 'hi' : h.air > 35 ? 'mid' : ''}"></i></span>${h.air}%</td>
          <td><span class="wa-pill st-${h.status.toLowerCase()}">${h.status}</span></td></tr><tr class="wa-why"><td colspan="7">${esc(h.why)}</td></tr>`;
      }).join('')}</tbody></table></div>
      <p class="wa-hint">Changes apply to the access point right away. Status uses what each access point heard: press <b>Scan</b> again to check your work.</p>`;
    }
    function setHTML() {
      const w = W();
      return `<section class="wa-card"><h3>Networks we broadcast (SSIDs)</h3><table class="wa-tbl"><thead><tr><th>SSID</th><th>Security</th><th>Network</th><th>Who uses it</th></tr></thead><tbody>${T().SSIDS.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.sec)}</td><td>${esc(s.vlan)}</td><td>${esc(s.who)}</td></tr>`).join('')}</tbody></table>
        <p class="wa-dim small">WPA3-Enterprise means every person signs in with their own Mochi Co. account, so nobody shares one password.</p></section>
        <section class="wa-card"><h3>Wireless intrusion detection</h3><label class="wa-tog"><input type="checkbox" data-wids ${w.wifi.wids ? 'checked' : ''}><span>Warn me about rogue access points (networks using our name that aren't ours)</span></label>
        <p class="wa-dim small">This controller only listens and warns. It never attacks, jams or kicks devices off other networks, not even a rogue: that's against the law and can hit the neighbors. Find it, unplug it, report it.</p></section>`;
    }
    // ---------- render ----------
    function render() {
      const w = ctx.world(); if (!w) return;
      T().ensure(w);
      const on = isOn();
      root.querySelector('.wa-lock').hidden = on;
      for (const x of root.querySelectorAll('.wa-top, .wa-tabs, .wa-main, .wa-foot')) x.hidden = !on;
      if (!on) { alertBox.hidden = true; return; }
      if (S.scannedFor && S.scannedFor !== w) { S.scannedFor = null; S.sel = null; }
      sel.innerHTML = w.wifi.aps.map(a => `<option value="${a.id}" ${a.id === S.from ? 'selected' : ''}>${esc(a.name)} (${esc(a.room)})</option>`).join('');
      root.querySelectorAll('[data-band]').forEach(b => b.classList.toggle('on', b.dataset.band === S.band));
      root.querySelectorAll('.wa-tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
      const sb = root.querySelector('.wa-scan'); sb.disabled = S.scanning; if (!S.scanning) sb.textContent = scanned() ? 'Scan again' : 'Scan';
      const rog = w.wifi.wids && scanned() ? T().rogueAlerts(w) : [];
      alertBox.hidden = !rog.length;
      if (rog.length) { const r = rog[0], l = T().loudest(w, r); alertBox.innerHTML = `<b>Possible rogue access point.</b> An ${r.sec === 'Open' ? 'open ' : ''}network named "${esc(r.ssid)}" (${esc(r.mac)}, ${esc(r.vendor)}) isn't one of ours. Loudest at ${esc(l ? l.ap.name : '?')}. <a href="#" data-show="${esc(r.id)}">Show it</a>`; }
      main.innerHTML = S.tab === 'nets' ? netsHTML() : S.tab === 'chan' ? chanHTML() : S.tab === 'aps' ? apsHTML() : setHTML();
      const n = scanned() ? T().heard(w, S.from).filter(r => r.rssi != null).length : 0;
      foot.textContent = scanned() ? `Last scan from ${apName(S.from)}: ${new Date(w.wifi.lastScan).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })} · ${n} radios heard on 2.4 and 5 GHz` : 'Not scanned yet';
    }
    root.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-scan]')) return doScan();
      const bd = t.closest('[data-band]'); if (bd) { S.band = bd.dataset.band; render(); return; }
      const tb = t.closest('[data-tab]'); if (tb) { e.preventDefault(); S.tab = tb.dataset.tab; render(); return; }
      const sh = t.closest('[data-show]'); if (sh) { e.preventDefault(); S.tab = 'nets'; S.band = '2.4'; S.sel = sh.dataset.show; render(); return; }
      const cl = t.closest('[data-cls]');
      if (cl && S.sel) { const w = W(), n = T().net(w, S.sel); if (n && T().classify(w, n, cl.dataset.cls || null, 'wifi')) { if (ctx.changed) ctx.changed(); if (ctx.toast) ctx.toast(`${n.ssid} (${n.mac}) is now ${CLS[n.cls || 'null'][0]}.`); } render(); return; }
      const tr = t.closest('tr[data-id]'); if (tr) { S.sel = S.sel === tr.dataset.id ? null : tr.dataset.id; render(); }
    });
    root.addEventListener('change', e => {
      const t = e.target, w = W();
      if (t === sel) { S.from = sel.value; S.sel = null; if (scanned()) doScan(); else render(); return; }
      if (t.matches('[data-wids]')) { if (T().setWids(w, t.checked, 'wifi')) { if (ctx.changed) ctx.changed(); if (ctx.toast) ctx.toast(`Rogue access point alerts are ${t.checked ? 'on' : 'off'}.`); } render(); return; }
      const tr = t.closest('tr[data-ap]');
      if (tr && t.dataset.k) {
        const ap = T().apById(w, tr.dataset.ap), k = t.dataset.k, v = k === 'on5' ? t.checked : +t.value;
        if (T().setAp(w, ap, { [k]: v }, 'wifi')) { if (ctx.changed) ctx.changed(); if (ctx.toast) ctx.toast(k === 'on5' ? `${ap.name}: 5 GHz radio ${v ? 'on' : 'off'}.` : `${ap.name} now uses channel ${v} (${k === 'ch24' ? '2.4' : '5'} GHz).`); }
        render();
      }
    });
    render();
    return {
      render,
      closeDialogs() { },
      onOpen(arg) { if (arg && ['nets', 'chan', 'aps', 'set'].includes(arg)) S.tab = arg; render(); root.focus({ preventScroll: true }); },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.wifi = {
    title: 'Wi-Fi Analyzer', short: 'Wi-Fi Analyzer', icon: ICON, size: [0.8, 0.84], kind: 'App',
    keywords: ['wifi', 'wi-fi', 'wireless', 'wlan', 'analyzer', 'access point', 'ap', 'ssid', 'channel', 'rogue', 'network+', 'sniff'],
    desktop: true, hidden: false, mount,
  };
})();
