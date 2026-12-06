// aduc.js: a cute "Active Directory Users and Computers" that works like the real console.
(function () {
  'use strict';
  const A = window.AD;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = s => encodeURIComponent(s), dec = s => decodeURIComponent(s);

  const ICON = {
    domain: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="#bfe6ff" stroke="#4a3352"/><path d="M2 8h12M8 1.5c-2.5 3-2.5 10 0 13M8 1.5c2.5 3 2.5 10 0 13" fill="none" stroke="#4a3352" stroke-width=".9"/></svg>',
    container: '<svg viewBox="0 0 16 16"><path d="M1.5 4.5h5l1.2 1.5h6.8v7.5h-13z" fill="#ffe08a" stroke="#4a3352"/></svg>',
    builtin: '<svg viewBox="0 0 16 16"><path d="M1.5 4.5h5l1.2 1.5h6.8v7.5h-13z" fill="#ffe08a" stroke="#4a3352"/><circle cx="11" cy="10" r="2" fill="#b8a4ff" stroke="#4a3352" stroke-width=".8"/></svg>',
    ou: '<svg viewBox="0 0 16 16"><path d="M1.5 4.5h5l1.2 1.5h6.8v7.5h-13z" fill="#ffc2d6" stroke="#4a3352"/><rect x="5" y="8" width="6" height="4" rx="1" fill="#fff" stroke="#4a3352" stroke-width=".8"/></svg>',
    user: '<svg viewBox="0 0 16 16"><circle cx="8" cy="5.5" r="3" fill="#ffd9c2" stroke="#4a3352"/><path d="M2.5 14.5c0-3.5 2.5-5 5.5-5s5.5 1.5 5.5 5z" fill="#8fc9ff" stroke="#4a3352"/></svg>',
    group: '<svg viewBox="0 0 16 16"><circle cx="5.5" cy="6" r="2.4" fill="#ffd9c2" stroke="#4a3352"/><circle cx="10.5" cy="6" r="2.4" fill="#ffd9c2" stroke="#4a3352"/><path d="M1 14c0-3 2-4.3 4.5-4.3S10 11 10 14zM6 14c0-3 2-4.3 4.5-4.3S15 11 15 14z" fill="#86dcb8" stroke="#4a3352"/></svg>',
    computer: '<svg viewBox="0 0 16 16"><rect x="1.5" y="2.5" width="13" height="8.5" rx="1" fill="#c9f1ff" stroke="#4a3352"/><path d="M6 11v2.5h4V11M4 14.5h8" stroke="#4a3352" fill="none"/></svg>',
  };
  const DOWN = '<span class="dis" title="Disabled"><svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3.6" fill="#fff" stroke="#4a3352" stroke-width=".8"/><path d="M2.2 3.4L4 5.4l1.8-2" stroke="#e0558c" stroke-width="1.2" fill="none"/></svg></span>';
  const typeLabel = o => o.type === 'user' ? 'User' : o.type === 'computer' ? 'Computer' : o.type === 'group' ? `Security Group - ${o.scope === 'DomainLocal' ? 'Domain Local' : o.scope}` : '';
  const cIcon = c => ICON[c.kind === 'ou' ? 'ou' : c.kind === 'builtin' ? 'builtin' : c.kind === 'domain' ? 'domain' : 'container'];
  const cType = c => c.kind === 'ou' ? 'Organizational Unit' : c.kind === 'builtin' ? 'builtinDomain' : 'Container';

  function mount(root, host) {
    const S = { dn: A.OU.mochi, open: new Set([A.ROOT, A.OU.mochi, A.OU.staff]), sel: null };
    const w = () => host.world();
    root.innerHTML = `<div class="aduc">
      <div class="aduc-bar" role="toolbar">
        <button data-act="newuser" title="New user in this folder"><svg viewBox="0 0 16 16"><circle cx="7" cy="5.5" r="3" fill="#ffd9c2" stroke="#4a3352"/><path d="M1.5 14.5c0-3.5 2.5-5 5.5-5s5.5 1.5 5.5 5z" fill="#8fc9ff" stroke="#4a3352"/><path d="M12.5 2v5M10 4.5h5" stroke="#e0558c" stroke-width="1.6"/></svg>New user</button>
        <button data-act="find"><svg viewBox="0 0 16 16"><circle cx="6.5" cy="6.5" r="4.5" fill="#e6f6ff" stroke="#4a3352" stroke-width="1.4"/><path d="M10 10l4.5 4.5" stroke="#4a3352" stroke-width="2"/></svg>Find</button>
        <span class="sep"></span>
        <span class="selacts"></span>
      </div>
      <div class="aduc-main">
        <nav class="aduc-tree" aria-label="Folders"></nav>
        <section class="aduc-list"><div class="aduc-path"></div><div class="aduc-scroll"><table><thead><tr><th>Name</th><th>Type</th><th>Description</th></tr></thead><tbody></tbody></table></div></section>
      </div>
      <div class="aduc-status"></div>
      <div class="aduc-menu" hidden></div>
      <div class="aduc-layer"></div>
    </div>`;
    const $ = s => root.querySelector(s);
    const layer = $('.aduc-layer'), menu = $('.aduc-menu');

    // ---------- rendering ----------
    function treeNode(c, depth) {
      const kids = A.children(w(), c.dn).containers.sort((a, b) => a.name.localeCompare(b.name));
      const open = S.open.has(c.dn);
      const cur = A.normDN(S.dn) === A.normDN(c.dn);
      let h = `<div class="tn${cur ? ' cur' : ''}" style="--d:${depth}" data-dn="${enc(c.dn)}" tabindex="0">` +
        (kids.length ? `<span class="tw" data-tw="${enc(c.dn)}">${open ? '▾' : '▸'}</span>` : '<span class="tw"></span>') +
        `<i class="ic">${cIcon(c)}</i><span>${esc(c.name)}</span></div>`;
      if (open) for (const k of kids) h += treeNode(k, depth + 1);
      return h;
    }
    function selActions() {
      const o = S.sel && A.byId(w(), S.sel);
      if (!o) return '<span class="hint">Select something to see what you can do with it.</span>';
      const b = (act, label) => `<button data-act="${act}">${label}</button>`;
      if (o.type === 'user') return b('props', 'Properties') + b('reset', 'Reset password') + b(o.enabled ? 'disable' : 'enable', o.enabled ? 'Disable' : 'Enable') + b('addgroup', 'Add to group') + b('move', 'Move') + b('copy', 'Copy') + b('delete', 'Delete');
      if (o.type === 'computer') return b('props', 'Properties') + b(o.enabled ? 'disable' : 'enable', o.enabled ? 'Disable' : 'Enable') + b('resetcomp', 'Reset account') + b('move', 'Move') + b('delete', 'Delete');
      if (o.type === 'group') return b('props', 'Properties') + b('move', 'Move') + b('delete', 'Delete');
      return '';
    }
    function render() {
      const W = w();
      if (!A.container(W, S.dn)) S.dn = A.ROOT;
      if (S.sel && !A.byId(W, S.sel)) S.sel = null;
      $('.aduc-tree').innerHTML = treeNode(A.container(W, A.ROOT), 0);
      $('.aduc-path').textContent = A.canonical(S.dn);
      const ch = A.children(W, S.dn);
      const rows = ch.containers.sort((a, b) => a.name.localeCompare(b.name)).map(c => `<tr data-cdn="${enc(c.dn)}" tabindex="0"><td><i class="ic">${cIcon(c)}</i>${esc(c.name)}</td><td>${cType(c)}</td><td>${esc(c.desc)}</td></tr>`)
        .concat(ch.objects.slice().sort((a, b) => a.name.localeCompare(b.name)).map(o => `<tr data-id="${enc(o.id)}" tabindex="0" class="${S.sel === o.id ? 'sel' : ''}"><td><i class="ic">${ICON[o.type]}${o.type !== 'group' && !o.enabled ? DOWN : ''}</i>${esc(o.name)}</td><td>${typeLabel(o)}</td><td>${esc(o.desc)}</td></tr>`));
      $('tbody').innerHTML = rows.join('') || '<tr class="empty"><td colspan="3">There are no items to show in this view.</td></tr>';
      $('.aduc-status').textContent = `${ch.containers.length + ch.objects.length} object${ch.containers.length + ch.objects.length === 1 ? '' : 's'}`;
      $('.selacts').innerHTML = selActions();
    }
    function go(dn) {
      S.dn = dn; S.sel = null;
      let p = dn; while (p && A.container(w(), A.parentDN(p))) { p = A.parentDN(p); S.open.add(p); }
      const W = w();
      for (const o of A.children(W, dn).objects) W.log.push({ t: Date.now(), op: 'peek', id: o.id, by: 'gui' });
      render();
    }
    function changed() { host.changed && host.changed(); render(); }
    function attempt(fn) { try { fn(); return true; } catch (e) { if (e instanceof A.ADError) { errorBox(e.message, e.hint); return false; } throw e; } }

    // ---------- dialogs ----------
    function dialog({ title, body, buttons, onButton, wide, onOpen }) {
      const d = document.createElement('div');
      d.className = 'dlg-wrap';
      d.innerHTML = `<div class="dlg${wide ? ' wide' : ''}" role="dialog" aria-label="${esc(title)}"><div class="dlg-t"><span>${esc(title)}</span><button class="x" data-b="cancel" aria-label="Close">✕</button></div><div class="dlg-b">${body}</div><div class="dlg-f">${(buttons || [['ok', 'OK', true]]).map(([k, l, p]) => `<button data-b="${k}" class="${p ? 'pri' : ''}">${l}</button>`).join('')}</div></div>`;
      layer.appendChild(d);
      const close = () => d.remove();
      d.addEventListener('click', e => {
        const b = e.target.closest('[data-b]'); if (!b) return;
        const k = b.dataset.b;
        if (k === 'cancel' || !onButton) { close(); return; }
        if (onButton(k, d, close) !== false && k !== 'apply' && !k.startsWith('_')) close();
      });
      d.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.stopPropagation(); close(); }
        if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { const p = d.querySelector('.dlg-f .pri'); if (p) { e.preventDefault(); p.click(); } }
      });
      if (onOpen) onOpen(d);
      const f = d.querySelector('input:not([disabled]):not([type=checkbox]), .dlg-f .pri'); if (f) setTimeout(() => f.focus(), 30);
      return d;
    }
    function errorBox(msg, hint, title) {
      dialog({ title: title || 'Active Directory Domain Services', body: `<div class="msg"><i class="big err">!</i><div><p>${esc(msg)}</p>${hint ? `<p class="tip">♡ ${esc(hint)}</p>` : ''}</div></div>`, buttons: [['ok', 'OK', true]] });
    }
    function infoBox(msg) { dialog({ title: 'Active Directory Domain Services', body: `<div class="msg"><i class="big">i</i><p>${esc(msg)}</p></div>`, buttons: [['ok', 'OK', true]] }); }
    function confirmBox(msg, yes) { dialog({ title: 'Active Directory Domain Services', body: `<div class="msg"><i class="big warn">?</i><p>${esc(msg)}</p></div>`, buttons: [['yes', 'Yes', true], ['cancel', 'No']], onButton: k => { if (k === 'yes') yes(); } }); }
    const field = (id, label, val, attrs) => `<label class="fl"><span>${label}</span><input id="${id}" value="${esc(val)}" ${attrs || ''} autocomplete="off" spellcheck="false"></label>`;
    const check = (id, label, on, attrs) => `<label class="ck"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${attrs || ''}><span>${label}</span></label>`;
    const val = (d, id) => d.querySelector('#' + id).value;
    const on = (d, id) => d.querySelector('#' + id).checked;

    function picker({ title, types, exclude }) {
      return new Promise(resolve => {
        const pool = () => w().objects.filter(o => types.includes(o.type) && !(exclude || []).includes(o.id)).sort((a, b) => a.name.localeCompare(b.name));
        const list = q => pool().filter(o => !q || A.lc(o.name + ' ' + o.sam).includes(A.lc(q))).map(o => `<label class="pk"><input type="checkbox" value="${enc(o.id)}"><i class="ic">${ICON[o.type]}</i><span>${esc(o.name)}</span><em>${esc(A.canonical(o.parent))}</em></label>`).join('') || '<p class="muted">No matches.</p>';
        dialog({
          title, wide: true,
          body: `<p class="muted">Enter the object names to select:</p><input id="pq" class="wide" placeholder="Type to search, like GG- or bun" autocomplete="off" spellcheck="false"><div class="pklist">${list('')}</div>`,
          buttons: [['ok', 'OK', true], ['cancel', 'Cancel']],
          onOpen: d => d.querySelector('#pq').addEventListener('input', e => { const keep = [...d.querySelectorAll('.pklist input:checked')].map(i => i.value); d.querySelector('.pklist').innerHTML = list(e.target.value); keep.forEach(v => { const i = d.querySelector(`.pklist input[value="${v}"]`); if (i) i.checked = true; }); }),
          onButton: (k, d) => {
            if (k === 'ok') {
              let ids = [...d.querySelectorAll('.pklist input:checked')].map(i => dec(i.value));
              if (!ids.length) { const q = A.lc(val(d, 'pq').trim()); const m = pool().filter(o => A.lc(o.name) === q || A.lc(o.sam) === q); if (m.length === 1) ids = [m[0].id]; else { errorBox(q ? `Couldn't find exactly one match for "${val(d, 'pq')}". Tick the one you want.` : 'Tick at least one, or press Cancel.'); return false; } }
              resolve(ids.map(id => A.byId(w(), id)).filter(Boolean));
            } else resolve([]);
          },
        });
      });
    }

    function userProps(o) {
      const W = w(); A.read(W, o, 'gui');
      let groups = A.groupsOf(W, o.id).map(g => g.id);
      const mgrOpts = W.objects.filter(u => u.type === 'user' && u.given && u.id !== o.id).sort((a, b) => a.name.localeCompare(b.name)).map(u => `<option value="${enc(u.id)}" ${o.manager === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('');
      const memberRows = () => groups.map(id => A.byId(w(), id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)).map(g => `<tr data-g="${enc(g.id)}" tabindex="0"><td><i class="ic">${ICON.group}</i>${esc(g.name)}</td><td>${esc(A.canonical(g.parent))}</td></tr>`).join('');
      const d = dialog({
        title: `${o.name} Properties`, wide: true,
        body: `<div class="tabs" role="tablist">${['General', 'Account', 'Organization', 'Member Of'].map((t, i) => `<button role="tab" data-tab="${i}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div>
        <div class="tabp" data-p="0"><div class="who"><i class="ic big">${ICON.user}</i><b>${esc(o.name)}</b></div>${field('g_given', 'First name:', o.given)}${field('g_sn', 'Last name:', o.surname)}${field('g_disp', 'Display name:', o.display)}${field('g_desc', 'Description:', o.desc)}${field('g_office', 'Office:', o.office)}${field('g_phone', 'Telephone number:', o.phone)}${field('g_mail', 'E-mail:', o.email)}</div>
        <div class="tabp" data-p="1" hidden>${field('a_upn', 'User logon name:', o.upn || '', 'readonly')}${field('a_sam', 'User logon name (pre-Windows 2000):', 'MOCHI\\' + o.sam, 'readonly')}
          <div class="box">${o.locked ? check('a_unlock', '<b>Unlock account.</b> This account is currently locked out on this Active Directory Domain Controller.', false) : check('a_unlock', 'Unlock account', false, 'disabled')}</div>
          <fieldset><legend>Account options:</legend>${check('a_must', 'User must change password at next logon', o.mustChange)}${check('a_cant', 'User cannot change password', false, 'disabled')}${check('a_never', 'Password never expires', o.neverExpires, 'disabled')}${check('a_dis', 'Account is disabled', !o.enabled)}</fieldset></div>
        <div class="tabp" data-p="2" hidden>${field('o_title', 'Job Title:', o.title)}${field('o_dept', 'Department:', o.dept)}${field('o_comp', 'Company:', o.company)}<label class="fl"><span>Manager:</span><select id="o_mgr"><option value="">(none)</option>${mgrOpts}</select></label></div>
        <div class="tabp" data-p="3" hidden><p class="muted">Member of:</p><div class="mtab"><table><thead><tr><th>Name</th><th>Active Directory Domain Services Folder</th></tr></thead><tbody class="mrows">${memberRows()}</tbody></table></div>
          <div class="row"><button data-b="_add">Add...</button><button data-b="_rem">Remove</button></div><p class="muted">Primary group: Domain Users</p></div>`,
        buttons: [['ok', 'OK', true], ['cancel', 'Cancel'], ['apply', 'Apply']],
        onOpen: dd => {
          dd.querySelector('.tabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (!t) return; dd.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b === t)); dd.querySelectorAll('.tabp').forEach(p => p.hidden = p.dataset.p !== t.dataset.tab); });
          dd.querySelector('.mrows').addEventListener('click', e => { const r = e.target.closest('tr'); if (!r) return; dd.querySelectorAll('.mrows tr').forEach(x => x.classList.toggle('sel', x === r)); });
        },
        onButton: (k, dd) => {
          if (k === '_add') { picker({ title: 'Select Groups', types: ['group'], exclude: groups }).then(gs => { gs.forEach(g => { if (!groups.includes(g.id)) groups.push(g.id); }); dd.querySelector('.mrows').innerHTML = memberRows(); }); return false; }
          if (k === '_rem') {
            const r = dd.querySelector('.mrows tr.sel'); if (!r) { errorBox('Pick a group in the list first.'); return false; }
            const id = dec(r.dataset.g);
            if (id === 'g:domain users') { errorBox('The primary group cannot be removed. Domain Users is the primary group for this user.', 'That\'s normal! Everyone stays in Domain Users.'); return false; }
            confirmBox(`Do you want to remove ${o.name} from the selected group(s)?`, () => { groups = groups.filter(g => g !== id); dd.querySelector('.mrows').innerHTML = memberRows(); });
            return false;
          }
          if (k === 'ok' || k === 'apply') {
            const W2 = w();
            const okk = attempt(() => {
              A.setAttrs(W2, o, { given: val(dd, 'g_given'), surname: val(dd, 'g_sn'), display: val(dd, 'g_disp'), desc: val(dd, 'g_desc'), office: val(dd, 'g_office'), phone: val(dd, 'g_phone'), email: val(dd, 'g_mail'),
                title: val(dd, 'o_title'), dept: val(dd, 'o_dept'), company: val(dd, 'o_comp'), manager: dd.querySelector('#o_mgr').value ? dec(dd.querySelector('#o_mgr').value) : '' }, 'gui');
              if (on(dd, 'a_unlock')) A.unlock(W2, o, 'gui');
              if (on(dd, 'a_must') !== !!o.mustChange) A.setAttrs(W2, o, { mustChange: on(dd, 'a_must') }, 'gui');
              if (on(dd, 'a_dis') === o.enabled) A.setEnabled(W2, o, !on(dd, 'a_dis'), 'gui');
              const now = A.groupsOf(W2, o.id).map(g => g.id);
              for (const id of groups) if (!now.includes(id)) A.addMember(W2, A.byId(W2, id), o, 'gui');
              for (const id of now) if (!groups.includes(id)) A.removeMember(W2, A.byId(W2, id), o, 'gui');
            });
            changed();
            if (!okk) return false;
            if (k === 'apply') { const u = dd.querySelector('#a_unlock'); if (u && u.checked) { u.checked = false; u.disabled = true; u.nextElementSibling.textContent = 'Unlock account'; } }
          }
        },
      });
      return d;
    }
    function groupProps(g) {
      const W = w(); A.read(W, g, 'gui');
      let members = g.members.slice();
      const rows = () => members.map(id => A.byId(w(), id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)).map(m => `<tr data-m="${enc(m.id)}" tabindex="0"><td><i class="ic">${ICON[m.type]}</i>${esc(m.name)}</td><td>${esc(A.canonical(m.parent))}</td></tr>`).join('');
      dialog({
        title: `${g.name} Properties`, wide: true,
        body: `<div class="tabs">${['General', 'Members'].map((t, i) => `<button data-tab="${i}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div>
          <div class="tabp" data-p="0"><div class="who"><i class="ic big">${ICON.group}</i><b>${esc(g.name)}</b></div>${field('gp_name', 'Group name (pre-Windows 2000):', g.sam, 'readonly')}${field('gp_desc', 'Description:', g.desc)}
          <div class="twocol"><fieldset><legend>Group scope</legend>${['DomainLocal', 'Global', 'Universal'].map(s => `<label class="ck"><input type="radio" disabled ${g.scope === s ? 'checked' : ''}><span>${s === 'DomainLocal' ? 'Domain local' : s}</span></label>`).join('')}</fieldset><fieldset><legend>Group type</legend><label class="ck"><input type="radio" disabled checked><span>Security</span></label><label class="ck"><input type="radio" disabled><span>Distribution</span></label></fieldset></div></div>
          <div class="tabp" data-p="1" hidden><p class="muted">Members:</p><div class="mtab"><table><thead><tr><th>Name</th><th>Active Directory Domain Services Folder</th></tr></thead><tbody class="mrows">${rows()}</tbody></table></div><div class="row"><button data-b="_add">Add...</button><button data-b="_rem">Remove</button></div></div>`,
        buttons: [['ok', 'OK', true], ['cancel', 'Cancel'], ['apply', 'Apply']],
        onOpen: dd => {
          dd.querySelector('.tabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (!t) return; dd.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b === t)); dd.querySelectorAll('.tabp').forEach(p => p.hidden = p.dataset.p !== t.dataset.tab); });
          dd.querySelector('.mrows').addEventListener('click', e => { const r = e.target.closest('tr'); if (!r) return; dd.querySelectorAll('.mrows tr').forEach(x => x.classList.toggle('sel', x === r)); });
        },
        onButton: (k, dd) => {
          if (k === '_add') { picker({ title: 'Select Users, Contacts, Computers, or Groups', types: ['user', 'group', 'computer'], exclude: members.concat(g.id) }).then(ms => { ms.forEach(m => { if (!members.includes(m.id)) members.push(m.id); }); dd.querySelector('.mrows').innerHTML = rows(); }); return false; }
          if (k === '_rem') {
            const r = dd.querySelector('.mrows tr.sel'); if (!r) { errorBox('Pick a member in the list first.'); return false; }
            const id = dec(r.dataset.m), m = A.byId(w(), id);
            if (m && A.primaryGroupId(m) === g.id) { errorBox(`The primary group cannot be removed. ${g.name} is the primary group for ${m.name}.`, 'That\'s normal! Leave this one.'); return false; }
            confirmBox(`Do you want to remove the selected member(s) from the group?`, () => { members = members.filter(x => x !== id); dd.querySelector('.mrows').innerHTML = rows(); });
            return false;
          }
          if (k === 'ok' || k === 'apply') {
            const W2 = w();
            const okk = attempt(() => {
              A.setAttrs(W2, g, { desc: val(dd, 'gp_desc') }, 'gui');
              for (const id of members) if (!g.members.includes(id)) A.addMember(W2, g, A.byId(W2, id), 'gui');
              for (const id of g.members.slice()) if (!members.includes(id)) A.removeMember(W2, g, A.byId(W2, id), 'gui');
            });
            changed(); if (!okk) return false;
          }
        },
      });
    }
    function compProps(c) {
      A.read(w(), c, 'gui');
      dialog({
        title: `${c.name} Properties`, wide: true,
        body: `<div class="tabs">${['General', 'Operating System'].map((t, i) => `<button data-tab="${i}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div>
          <div class="tabp" data-p="0"><div class="who"><i class="ic big">${ICON.computer}</i><b>${esc(c.name)}</b>${c.enabled ? '' : ' <em class="muted">(disabled)</em>'}</div>${field('c_sam', 'Computer name (pre-Windows 2000):', c.name, 'readonly')}${field('c_dns', 'DNS name:', c.dns, 'readonly')}${field('c_role', 'DC Type:', c.name === 'DC01' ? 'Writable domain controller' : 'Workstation or server', 'readonly')}${field('c_desc', 'Description:', c.desc)}</div>
          <div class="tabp" data-p="1" hidden>${field('c_os', 'Name:', c.os, 'readonly')}${field('c_ver', 'Version:', c.osVersion, 'readonly')}</div>`,
        buttons: [['ok', 'OK', true], ['cancel', 'Cancel'], ['apply', 'Apply']],
        onOpen: dd => dd.querySelector('.tabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (!t) return; dd.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b === t)); dd.querySelectorAll('.tabp').forEach(p => p.hidden = p.dataset.p !== t.dataset.tab); }),
        onButton: (k, dd) => { if (k === 'ok' || k === 'apply') { const okk = attempt(() => A.setAttrs(w(), c, { desc: val(dd, 'c_desc') }, 'gui')); changed(); if (!okk) return false; } },
      });
    }
    function props(o) { if (!o) return; if (o.type === 'user') userProps(o); else if (o.type === 'group') groupProps(o); else if (o.type === 'computer') compProps(o); }

    function resetPwd(o) {
      dialog({
        title: 'Reset Password',
        body: `${field('r_p1', 'New password:', '', 'type="password"')}${field('r_p2', 'Confirm password:', '', 'type="password"')}${check('r_must', 'User must change password at next logon', true)}
          <p class="muted">The user must log off and then log on again for the change to take effect.</p>
          <p>Account Lockout Status on this Domain Controller: <b>${o.locked ? 'Locked out' : 'Unlocked'}</b></p>${check('r_unlock', 'Unlock the user\'s account', false, o.locked ? '' : 'disabled')}`,
        buttons: [['ok', 'OK', true], ['cancel', 'Cancel']],
        onButton: (k, dd) => {
          if (k !== 'ok') return;
          if (val(dd, 'r_p1') !== val(dd, 'r_p2')) { errorBox('The passwords you typed do not match. Type the new password in both text boxes.'); return false; }
          const okk = attempt(() => A.setPassword(w(), o, val(dd, 'r_p1'), { mustChange: on(dd, 'r_must'), unlock: on(dd, 'r_unlock') }, 'gui'));
          changed();
          if (!okk) return false;
          infoBox(`The password for ${o.name} has been changed.`);
        },
      });
    }
    function moveDlg(o) {
      const opts = (c, d) => {
        const kids = A.children(w(), c.dn).containers.filter(k => k.kind !== 'builtin').sort((a, b) => a.name.localeCompare(b.name));
        return `<label class="mv" style="--d:${d}"><input type="radio" name="mvt" value="${enc(c.dn)}" ${c.kind === 'domain' ? 'disabled' : ''}><i class="ic">${cIcon(c)}</i><span>${esc(c.name)}</span></label>` + kids.map(k => opts(k, d + 1)).join('');
      };
      dialog({
        title: 'Move', body: `<p class="muted">Move object into container:</p><div class="mvlist">${opts(A.container(w(), A.ROOT), 0)}</div>`,
        buttons: [['ok', 'OK', true], ['cancel', 'Cancel']],
        onButton: (k, dd) => {
          if (k !== 'ok') return;
          const r = dd.querySelector('input[name=mvt]:checked');
          if (!r) { errorBox('Pick where to move it.'); return false; }
          const okk = attempt(() => A.move(w(), o, dec(r.value), 'gui'));
          changed(); if (!okk) return false;
        },
      });
    }
    function newUser(copyFrom) {
      const parent = copyFrom ? copyFrom.parent : S.dn;
      const c = A.container(w(), parent);
      if (!c || c.kind === 'builtin') { errorBox('You can\'t create a user here. Pick an OU (like Mochi Co > Staff > Bakery) first.'); return; }
      let page = 0;
      const d = dialog({
        title: copyFrom ? 'Copy Object - User' : 'New Object - User', wide: true,
        body: `<p class="muted">Create in: ${esc(A.canonical(parent))}</p>
          <div class="pg" data-pg="0"><div class="twocol">${field('n_first', 'First name:', '')}${field('n_init', 'Initials:', '')}</div>${field('n_last', 'Last name:', '')}${field('n_full', 'Full name:', '')}
            <label class="fl"><span>User logon name:</span><span class="inl"><input id="n_sam" autocomplete="off" spellcheck="false"><select id="n_sfx"><option>@mochi.local</option></select></span></label>
            <label class="fl"><span>User logon name (pre-Windows 2000):</span><span class="inl"><input value="MOCHI\\" readonly class="narrow"><input id="n_pre" readonly></span></label></div>
          <div class="pg" data-pg="1" hidden>${field('n_p1', 'Password:', '', 'type="password"')}${field('n_p2', 'Confirm password:', '', 'type="password"')}${check('n_must', 'User must change password at next logon', copyFrom ? copyFrom.mustChange || true : true)}${check('n_cant', 'User cannot change password', false, 'disabled')}${check('n_never', 'Password never expires', false, 'disabled')}${check('n_dis', 'Account is disabled', copyFrom ? !copyFrom.enabled : false)}</div>
          <div class="pg" data-pg="2" hidden><p>When you click Finish, the following object will be created:</p><pre class="sum"></pre></div>`,
        buttons: [['_back', '&lt; Back'], ['_next', 'Next &gt;', true], ['cancel', 'Cancel']],
        onOpen: dd => {
          let touchedFull = false;
          const sync = () => { if (!touchedFull) dd.querySelector('#n_full').value = [val(dd, 'n_first'), val(dd, 'n_init') ? val(dd, 'n_init') + '.' : '', val(dd, 'n_last')].filter(Boolean).join(' '); };
          dd.querySelector('#n_first').addEventListener('input', sync); dd.querySelector('#n_last').addEventListener('input', sync); dd.querySelector('#n_init').addEventListener('input', sync);
          dd.querySelector('#n_full').addEventListener('input', () => touchedFull = true);
          dd.querySelector('#n_sam').addEventListener('input', e => dd.querySelector('#n_pre').value = e.target.value.slice(0, 20));
          dd.querySelector('[data-b=_back]').disabled = true;
        },
        onButton: (k, dd, close) => {
          const show = () => { dd.querySelectorAll('.pg').forEach(p => p.hidden = +p.dataset.pg !== page); dd.querySelector('[data-b=_back]').disabled = page === 0; dd.querySelector('[data-b=_next]').innerHTML = page === 2 ? 'Finish' : 'Next &gt;'; const f = dd.querySelector(`.pg[data-pg="${page}"] input:not([readonly])`); if (f) f.focus(); };
          if (k === '_back') { page = Math.max(0, page - 1); show(); return false; }
          if (k !== '_next') return;
          if (page === 0) {
            if (!val(dd, 'n_full').trim()) { errorBox('Type a full name.'); return false; }
            if (!val(dd, 'n_sam').trim()) { errorBox('Type a user logon name.', 'Mochi Co. rule: first initial + last name, lowercase. Toffee Crumble → tcrumble'); return false; }
            page = 1; show(); return false;
          }
          if (page === 1) {
            if (val(dd, 'n_p1') !== val(dd, 'n_p2')) { errorBox('The passwords you typed do not match. Type the new password in both text boxes.'); return false; }
            const p = A.passwordProblem(val(dd, 'n_p1'), val(dd, 'n_sam'));
            if (p) { errorBox(`Windows cannot set the password for ${val(dd, 'n_full')} because: ${A.PWD_MSG}`, p); return false; }
            dd.querySelector('.sum').textContent = `Full name: ${val(dd, 'n_full')}\n\nUser logon name: ${val(dd, 'n_sam').trim()}@mochi.local\n\n${on(dd, 'n_must') ? 'The user must change the password at next logon.\n' : ''}${on(dd, 'n_dis') ? 'The account is disabled.' : ''}${copyFrom ? `\nGroups copied from ${copyFrom.name}.` : ''}`;
            page = 2; show(); return false;
          }
          const W = w(); let u;
          const okk = attempt(() => {
            const sam = val(dd, 'n_sam').trim();
            u = A.createUser(W, { name: val(dd, 'n_full').trim(), given: val(dd, 'n_first').trim(), surname: val(dd, 'n_last').trim(), display: val(dd, 'n_full').trim(), sam, upn: sam + '@mochi.local',
              parent, pwd: val(dd, 'n_p1'), enabled: !on(dd, 'n_dis'), mustChange: on(dd, 'n_must'), company: copyFrom ? copyFrom.company : '', dept: copyFrom ? copyFrom.dept : '' }, 'gui');
            if (copyFrom) { if (copyFrom.manager) A.setAttrs(W, u, { manager: copyFrom.manager }, 'gui'); for (const g of A.groupsOf(W, copyFrom.id)) if (g.id !== 'g:domain users') A.addMember(W, g, u, 'gui'); }
          });
          changed();
          if (!okk) return false;
          S.sel = u.id; render(); close();
        },
      });
      return d;
    }
    function findDlg() {
      const run = (q, kind, dis) => w().objects.filter(o => (kind === 'all' || o.type === kind) && (!dis || (o.type !== 'group' && !o.enabled)) && (!q || A.lc(o.name + ' ' + o.sam + ' ' + o.desc).includes(A.lc(q)))).sort((a, b) => a.name.localeCompare(b.name));
      const rows = list => list.map(o => `<tr data-f="${enc(o.id)}" tabindex="0"><td><i class="ic">${ICON[o.type]}${o.type !== 'group' && !o.enabled ? DOWN : ''}</i>${esc(o.name)}</td><td>${typeLabel(o)}</td><td>${esc(A.canonical(o.parent))}</td></tr>`).join('') || '<tr class="empty"><td colspan="3">No matches.</td></tr>';
      dialog({
        title: 'Find Users, Contacts, and Groups', wide: true,
        body: `<div class="inl"><label class="fl"><span>Find:</span><select id="f_k"><option value="all">Users, Contacts, Groups and Computers</option><option value="user">Users</option><option value="group">Groups</option><option value="computer">Computers</option></select></label></div>
          ${field('f_q', 'Name:', '')}${check('f_dis', 'Only disabled accounts', false)}
          <div class="mtab tall"><table><thead><tr><th>Name</th><th>Type</th><th>Folder</th></tr></thead><tbody class="frows">${rows(run('', 'all', false))}</tbody></table></div><p class="muted">Double-click a result to open it.</p>`,
        buttons: [['_go', 'Find Now', true], ['cancel', 'Close']],
        onOpen: dd => {
          const upd = () => dd.querySelector('.frows').innerHTML = rows(run(val(dd, 'f_q'), dd.querySelector('#f_k').value, on(dd, 'f_dis')));
          dd.querySelector('#f_q').addEventListener('input', upd); dd.querySelector('#f_k').addEventListener('change', upd); dd.querySelector('#f_dis').addEventListener('change', upd);
          dd.querySelector('.frows').addEventListener('dblclick', e => { const r = e.target.closest('[data-f]'); if (r) props(A.byId(w(), dec(r.dataset.f))); });
          dd.querySelector('.frows').addEventListener('keydown', e => { const r = e.target.closest('[data-f]'); if (r && e.key === 'Enter') props(A.byId(w(), dec(r.dataset.f))); });
        },
        onButton: (k, dd) => { if (k === '_go') { dd.querySelector('#f_q').dispatchEvent(new Event('input')); return false; } },
      });
    }

    // ---------- actions ----------
    function act(name, o) {
      const W = w();
      switch (name) {
        case 'newuser': return newUser();
        case 'find': return findDlg();
        case 'props': return props(o);
        case 'reset': return o && resetPwd(o);
        case 'enable': case 'disable':
          if (!o) return;
          if (attempt(() => A.setEnabled(W, o, name === 'enable', 'gui'))) { changed(); infoBox(`Object ${o.name} has been ${name}d.`); } else changed();
          return;
        case 'addgroup': return o && picker({ title: 'Select Groups', types: ['group'], exclude: A.groupsOf(W, o.id).map(g => g.id) }).then(gs => { if (!gs.length) return; if (attempt(() => gs.forEach(g => A.addMember(w(), g, o, 'gui')))) { changed(); infoBox('The Add to Group operation was successfully completed.'); } else changed(); });
        case 'move': return o && moveDlg(o);
        case 'copy': return o && newUser(o);
        case 'delete': return o && confirmBox(`Are you sure you want to delete the ${typeLabel(o).split(' - ')[0]} named '${o.name}'?`, () => { attempt(() => A.remove(w(), o, 'gui')); S.sel = null; changed(); });
        case 'resetcomp': return o && confirmBox('Are you sure you want to reset this computer account?', () => { if (attempt(() => A.setPassword(w(), o, null, {}, 'gui'))) { changed(); infoBox(`Account ${o.name} was successfully reset.`); } });
      }
    }
    function showMenu(x, y, o, cdn) {
      let items;
      if (o && o.type === 'user') items = [['copy', 'Copy...'], ['addgroup', 'Add to a group...'], [o.enabled ? 'disable' : 'enable', o.enabled ? 'Disable Account' : 'Enable Account'], ['reset', 'Reset Password...'], ['move', 'Move...'], ['-'], ['delete', 'Delete'], ['-'], ['props', 'Properties']];
      else if (o && o.type === 'computer') items = [[o.enabled ? 'disable' : 'enable', o.enabled ? 'Disable Account' : 'Enable Account'], ['resetcomp', 'Reset Account'], ['move', 'Move...'], ['-'], ['delete', 'Delete'], ['-'], ['props', 'Properties']];
      else if (o && o.type === 'group') items = [['move', 'Move...'], ['-'], ['delete', 'Delete'], ['-'], ['props', 'Properties']];
      else items = [['newuser', 'New User...'], ['find', 'Find...']];
      menu.innerHTML = items.map(([k, l]) => k === '-' ? '<hr>' : `<button data-m="${k}">${l}</button>`).join('');
      menu.hidden = false;
      const r = root.querySelector('.aduc').getBoundingClientRect();
      menu.style.left = Math.min(x - r.left, r.width - 190) + 'px'; menu.style.top = Math.min(y - r.top, r.height - menu.offsetHeight - 6) + 'px';
      menu._o = o; menu._cdn = cdn;
      const first = menu.querySelector('button'); if (first) first.focus();
    }
    const hideMenu = () => { menu.hidden = true; };

    root.addEventListener('click', e => {
      if (!e.target.closest('.aduc-menu')) hideMenu();
      if (e.target.closest('.aduc-layer')) return;
      const m = e.target.closest('[data-m]');
      if (m) { const o = menu._o; if (menu._cdn) S.dn = menu._cdn; hideMenu(); act(m.dataset.m, o); return; }
      const tw = e.target.closest('[data-tw]');
      if (tw) { const dn = dec(tw.dataset.tw); S.open.has(dn) ? S.open.delete(dn) : S.open.add(dn); render(); return; }
      const tn = e.target.closest('.tn');
      if (tn) { const dn = dec(tn.dataset.dn); S.open.add(dn); go(dn); return; }
      const b = e.target.closest('[data-act]');
      if (b) { act(b.dataset.act, S.sel && A.byId(w(), S.sel)); return; }
      const row = e.target.closest('tr[data-id]');
      if (row) { S.sel = dec(row.dataset.id); render(); const r = root.querySelector(`tr[data-id="${row.dataset.id}"]`); if (r) r.focus(); return; }
    });
    root.addEventListener('dblclick', e => {
      if (e.target.closest('.aduc-layer')) return;
      const row = e.target.closest('tr[data-id]'); if (row) return props(A.byId(w(), dec(row.dataset.id)));
      const cr = e.target.closest('tr[data-cdn]'); if (cr) return go(dec(cr.dataset.cdn));
    });
    root.addEventListener('contextmenu', e => {
      if (e.target.closest('.aduc-layer')) return;
      const row = e.target.closest('tr[data-id]'), tn = e.target.closest('.tn'), cr = e.target.closest('tr[data-cdn]');
      if (!row && !tn && !cr && !e.target.closest('.aduc-list')) return;
      e.preventDefault();
      if (row) { S.sel = dec(row.dataset.id); render(); showMenu(e.clientX, e.clientY, A.byId(w(), S.sel)); }
      else showMenu(e.clientX, e.clientY, null, tn ? dec(tn.dataset.dn) : cr ? dec(cr.dataset.cdn) : null);
    });
    root.addEventListener('keydown', e => {
      if (e.target.closest('.aduc-layer')) return;
      if (e.key === 'Escape') hideMenu();
      const row = e.target.closest('tr[data-id]');
      if (row && e.key === 'Enter') props(A.byId(w(), dec(row.dataset.id)));
      if (row && e.key === 'Delete') act('delete', A.byId(w(), dec(row.dataset.id)));
      const cr = e.target.closest('tr[data-cdn]'); if (cr && e.key === 'Enter') go(dec(cr.dataset.cdn));
      const tn = e.target.closest('.tn'); if (tn && e.key === 'Enter') go(dec(tn.dataset.dn));
      if ((row || cr) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const rows = [...root.querySelectorAll('tbody tr[tabindex]')]; const i = rows.indexOf(row || cr); const n = rows[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { if (n.dataset.id) { S.sel = dec(n.dataset.id); render(); const r = root.querySelector(`tr[data-id="${n.dataset.id}"]`); r && r.focus(); } else n.focus(); } }
    });

    render();
    return { render, closeDialogs: () => { layer.innerHTML = ''; hideMenu(); }, busy: () => !!layer.children.length };
  }
  window.ADUC = { mount };
})();
