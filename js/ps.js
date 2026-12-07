// ps.js: a small PowerShell 5.1 look-alike with the ActiveDirectory module.
// It parses real PowerShell syntax (pipes, variables, -Param:value, (sub expressions),
// { script blocks }, Where-Object, ForEach-Object) and talks to the pretend AD in ad.js.
(function () {
  'use strict';
  const A = window.AD;
  const lc = A.lc;

  class PSError extends Error {
    constructor(msg, cat, hint) { super(msg); this.cat = cat || 'InvalidOperation'; this.hint = hint || ''; }
  }
  class SecureString { constructor(v) { Object.defineProperty(this, 'v', { value: String(v), enumerable: false }); } toString() { return 'System.Security.SecureString'; } }
  const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: false, writable: true });

  // ---------------- tokenizer ----------------
  const QUOTES = { "'": "'", '"': '"', '\u2018': '\u2019', '\u2019': '\u2019', '\u201c': '\u201d', '\u201d': '\u201d' };
  function matchClose(src, i, open, close) {
    let depth = 1;
    while (i < src.length) {
      const c = src[i];
      if (QUOTES[c]) { i = readStr(src, i).end; continue; }
      if (c === open) depth++;
      else if (c === close) { depth--; if (!depth) return i; }
      i++;
    }
    throw new PSError(`Missing closing '${close}' in statement.`, 'ParserError');
  }
  function readStr(src, i) {
    const q = src[i], end = QUOTES[q], dbl = q === '"' || q === '\u201c' || q === '\u201d';
    let j = i + 1, v = '';
    while (j < src.length) {
      const c = src[j];
      if (dbl && c === '`' && j + 1 < src.length) { const n = src[j + 1]; v += n === 'n' ? '\n' : n === 't' ? '\t' : n; j += 2; continue; }
      if (c === end || (dbl && (c === '"' || c === '\u201d')) || (!dbl && (c === "'" || c === '\u2019'))) {
        if (src[j + 1] === c) { v += c; j += 2; continue; }
        return { tok: { t: 'str', v, interp: dbl }, end: j + 1 };
      }
      v += c; j++;
    }
    throw new PSError('The string is missing the terminator: ' + (dbl ? '"' : "'") + '.', 'ParserError');
  }
  const STOP = ' \t\r\n|;,(){}\'"\u2018\u2019\u201c\u201d';
  function tokenize(src, hashKeys) {
    const T = []; let i = 0; const n = src.length;
    const stop = hashKeys ? STOP + '=' : STOP; // inside @{ } a key ends at '=' even with no spaces: @{LogName='Security'}
    while (i < n) {
      const c = src[i];
      if (c === '\n') { T.push({ t: 'semi' }); i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r' || c === '\u00a0') { i++; continue; }
      if (c === '`' && (i + 1 >= n || /\s/.test(src[i + 1]))) { i += 2; continue; }
      if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '|') { T.push({ t: 'pipe' }); i++; continue; }
      if (c === ';') { T.push({ t: 'semi' }); i++; continue; }
      if (c === ',') { T.push({ t: 'comma' }); i++; continue; }
      if (c === '!' && src[i + 1] !== '=') { T.push({ t: 'not' }); i++; continue; }
      if (c === '(' || ((c === '$' || c === '@') && src[i + 1] === '(')) {
        const s = c === '(' ? i + 1 : i + 2, e = matchClose(src, s, '(', ')');
        T.push({ t: 'sub', text: src.slice(s, e), arr: c === '@' }); i = e + 1; continue;
      }
      if (c === '@' && src[i + 1] === '{') { const e = matchClose(src, i + 2, '{', '}'); T.push({ t: 'hash', text: src.slice(i + 2, e) }); i = e + 1; continue; }
      if (c === '{') { const e = matchClose(src, i + 1, '{', '}'); T.push({ t: 'block', text: src.slice(i + 1, e) }); i = e + 1; continue; }
      if (QUOTES[c]) { const r = readStr(src, i); T.push(r.tok); i = r.end; continue; }
      if (c === '$') {
        let j = i + 1;
        if (src[j] === '{') { const e = src.indexOf('}', j); T.push({ t: 'var', name: src.slice(j + 1, e), path: [] }); i = e + 1; continue; }
        while (j < n && /[\w:?]/.test(src[j])) j++;
        const name = src.slice(i + 1, j), path = [];
        while (src[j] === '.' && /[A-Za-z_]/.test(src[j + 1] || '')) { let k = j + 1; while (k < n && /\w/.test(src[k])) k++; path.push(src.slice(j + 1, k)); j = k; }
        T.push({ t: 'var', name, path }); i = j; continue;
      }
      if (c === '=' && src[i + 1] !== '=') { T.push({ t: 'assign' }); i++; continue; }
      if ((c === '-' || c === '\u2013' || c === '\u2014') && /[A-Za-z?]/.test(src[i + 1] || '')) {
        let j = i + 1; while (j < n && /[\w?]/.test(src[j])) j++;
        const tok = { t: 'param', name: src.slice(i + 1, j) };
        if (src[j] === ':') { tok.colon = true; j++; }
        T.push(tok); i = j; continue;
      }
      let j = i; while (j < n && !stop.includes(src[j])) j++;
      const v = src.slice(i, j);
      if (/^-?\d+(\.\d+)?$/.test(v)) T.push({ t: 'num', v: Number(v) }); else T.push({ t: 'word', v });
      i = j;
    }
    return T;
  }
  const tokText = t => !t ? '' : t.t === 'word' ? t.v : t.t === 'str' ? `'${t.v}'` : t.t === 'num' ? String(t.v) : t.t === 'var' ? '$' + t.name + t.path.map(p => '.' + p).join('') : t.t === 'param' ? '-' + t.name : t.t === 'sub' ? `(${t.text})` : t.t === 'block' ? `{${t.text}}` : t.t === 'pipe' ? '|' : t.t === 'comma' ? ',' : t.t;

  // ---------------- parser ----------------
  function splitOn(toks, kind) { const out = [[]]; for (const t of toks) { if (t.t === kind) out.push([]); else out[out.length - 1].push(t); } return out; }
  function parseStatements(toks) {
    return splitOn(toks, 'semi').filter(s => s.length).map(st => {
      if (st[0].t === 'var' && st[1] && st[1].t === 'assign') {
        if (st[0].path.length) throw new PSError('Setting properties directly isn\'t supported on this server. Use Set-ADUser instead.', 'NotSupported');
        return { kind: 'assign', name: st[0].name, pipe: parsePipeline(st.slice(2)) };
      }
      return { kind: 'pipe', pipe: parsePipeline(st) };
    });
  }
  function parsePipeline(toks) {
    if (!toks.length) throw new PSError('You must provide a value expression following the \'=\' operator.', 'ParserError');
    return splitOn(toks, 'pipe').map((seg, idx) => {
      if (!seg.length) throw new PSError('An empty pipe element is not allowed.', 'ParserError');
      if (seg[0].t === 'word' && !(idx === 0 && /^[\d.]+$/.test(seg[0].v))) return { kind: 'cmd', name: seg[0].v, args: seg.slice(1) };
      if (idx > 0) throw new PSError('Expressions are only allowed as the first element of a pipeline.', 'ParserError');
      return { kind: 'expr', toks: seg };
    });
  }

  const CMP = ['eq', 'ne', 'like', 'notlike', 'match', 'notmatch', 'gt', 'ge', 'lt', 'le', 'contains', 'notcontains', 'in', 'notin'];
  const normOp = op => { op = lc(op); return /^[ic](eq|ne|like|notlike|match|notmatch|gt|ge|lt|le|contains|notcontains|in|notin)$/.test(op) ? op.slice(1) : op; };
  function parseExpr(toks) {
    let i = 0;
    const peek = () => toks[i], next = () => toks[i++];
    const isOp = (t, names) => t && t.t === 'param' && names.includes(normOp(t.name));
    const orE = () => { let l = andE(); while (isOp(peek(), ['or', 'xor'])) { const op = normOp(next().name); l = { k: 'bin', op, l, r: andE() }; } return l; };
    const andE = () => { let l = notE(); while (isOp(peek(), ['and'])) { next(); l = { k: 'bin', op: 'and', l, r: notE() }; } return l; };
    const notE = () => { if (isOp(peek(), ['not']) || (peek() && peek().t === 'not')) { next(); return { k: 'not', e: notE() }; } return cmpE(); };
    const cmpE = () => { const l = prim('left'); if (isOp(peek(), CMP)) { const op = normOp(next().name); return { k: 'cmp', op, l, r: prim('right') }; } return l; };
    const prim = side => {
      const t = next();
      if (!t) throw new PSError('Missing expression after operator.', 'ParserError');
      if (t.t === 'sub') return { k: 'group', e: parseExpr(tokenize(t.text)) };
      if (t.t === 'var') return { k: 'var', name: t.name, path: t.path };
      if (t.t === 'str') return { k: 'lit', v: t.v, interp: t.interp };
      if (t.t === 'num') return { k: 'lit', v: t.v };
      if (t.t === 'word') return { k: 'word', v: t.v, side };
      throw new PSError(`Unexpected token '${tokText(t)}' in expression or statement.`, 'ParserError');
    };
    if (!toks.length) return { k: 'lit', v: true };
    const ast = orE();
    if (i < toks.length) throw new PSError(`Unexpected token '${tokText(toks[i])}' in expression or statement.`, 'ParserError');
    return ast;
  }

  // ---------------- values ----------------
  const isObj = v => v && typeof v === 'object' && !(v instanceof Date) && !(v instanceof SecureString) && !Array.isArray(v);
  function getProp(o, name) {
    if (o == null) return null;
    if (Array.isArray(o)) return o.map(x => getProp(x, name));
    if (typeof o === 'string' && lc(name) === 'length') return o.length;
    if (!isObj(o)) return null;
    const k = Object.keys(o).find(k => lc(k) === lc(name));
    if (k !== undefined) return o[k];
    if (lc(name) === 'count') return 1;
    return undefined;
  }
  const truthy = v => v == null ? false : Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.length > 0 : typeof v === 'number' ? v !== 0 : !!v;
  const str = v => v == null ? '' : v instanceof Date ? fmtDate(v) : typeof v === 'boolean' ? (v ? 'True' : 'False') : Array.isArray(v) ? v.map(str).join(' ') : String(v);
  function eq(a, b) {
    if (a == null || b == null) return a == null && b == null;
    if (a instanceof Date) return +a === +(b instanceof Date ? b : new Date(b));
    if (typeof a === 'boolean') return typeof b === 'boolean' ? a === b : lc(b) === lc(str(a));
    if (typeof a === 'number') return a === Number(b);
    return lc(str(a)) === lc(str(b));
  }
  function order(a, b) {
    if (a instanceof Date || b instanceof Date) return +new Date(a) - +new Date(b);
    if (typeof a === 'number' && !isNaN(Number(b))) return a - Number(b);
    return lc(str(a)).localeCompare(lc(str(b)));
  }
  const wild = p => new RegExp('^' + str(p).replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
  function compare(a, b, op) {
    if (Array.isArray(a) && !['contains', 'notcontains'].includes(op)) return a.filter(x => compare(x, b, op));
    switch (op) {
      case 'eq': return eq(a, b); case 'ne': return !eq(a, b);
      case 'like': return wild(b).test(str(a)); case 'notlike': return !wild(b).test(str(a));
      case 'match': case 'notmatch': { let re; try { re = new RegExp(str(b), 'i'); } catch (e) { throw new PSError(`Invalid regular expression pattern: ${str(b)}.`, 'InvalidArgument'); } return op === 'match' ? re.test(str(a)) : !re.test(str(a)); }
      case 'gt': return order(a, b) > 0; case 'ge': return order(a, b) >= 0;
      case 'lt': return order(a, b) < 0; case 'le': return order(a, b) <= 0;
      case 'contains': return [].concat(a == null ? [] : a).some(x => eq(x, b));
      case 'notcontains': return ![].concat(a == null ? [] : a).some(x => eq(x, b));
      case 'in': return [].concat(b == null ? [] : b).some(x => eq(a, x));
      case 'notin': return ![].concat(b == null ? [] : b).some(x => eq(a, x));
    }
    return false;
  }

  const pad2 = n => String(n).padStart(2, '0');
  function fmtDate(d) { const h = d.getHours(); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h % 12 || 12}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${h < 12 ? 'AM' : 'PM'}`; }
  function longDate(d) { return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) + ' ' + fmtDate(d).split(' ').slice(1).join(' '); }

  // ---------------- AD object views ----------------
  const dt = t => t ? new Date(t) : null;
  const nz = v => v === '' || v == null ? null : v;
  function fullProps(w, o) {
    const dn = A.dnOf(o);
    const memberOf = A.groupsOf(w, o.id).filter(g => g.id !== A.primaryGroupId(o)).map(A.dnOf);
    if (o.type === 'user') {
      const mgr = o.manager ? A.byId(w, o.manager) : null;
      return {
        AccountExpirationDate: null, BadLogonCount: o.badPwd, CannotChangePassword: false, CanonicalName: A.canonical(dn), City: null, CN: o.name, Company: nz(o.company),
        Created: dt(o.created), Department: nz(o.dept), Description: nz(o.desc), DisplayName: nz(o.display), DistinguishedName: dn, EmailAddress: nz(o.email), Enabled: o.enabled,
        GivenName: nz(o.given), LastLogonDate: dt(o.lastLogon), LockedOut: o.locked, Manager: mgr ? A.dnOf(mgr) : null, MemberOf: memberOf, Modified: dt(o.modified), Name: o.name,
        ObjectCategory: 'CN=Person,CN=Schema,CN=Configuration,' + A.ROOT, ObjectClass: 'user', ObjectGUID: o.guid, Office: nz(o.office), OfficePhone: nz(o.phone),
        PasswordExpired: !!o.mustChange, PasswordLastSet: o.mustChange || !o.pwdSet ? null : dt(o.pwdSet), PasswordNeverExpires: !!o.neverExpires, PrimaryGroup: 'CN=Domain Users,CN=Users,' + A.ROOT,
        SamAccountName: o.sam, SID: o.sid, Surname: nz(o.surname), Title: nz(o.title), UserPrincipalName: nz(o.upn),
      };
    }
    if (o.type === 'computer') return {
      CanonicalName: A.canonical(dn), CN: o.name, Created: dt(o.created), Description: nz(o.desc), DistinguishedName: dn, DNSHostName: o.dns, Enabled: o.enabled, IPv4Address: o.ip,
      LastLogonDate: dt(o.lastLogon), MemberOf: memberOf, Modified: dt(o.modified), Name: o.name, ObjectClass: 'computer', ObjectGUID: o.guid, OperatingSystem: o.os,
      OperatingSystemVersion: o.osVersion, PasswordLastSet: dt(o.pwdSet), SamAccountName: o.sam, SID: o.sid, UserPrincipalName: null,
    };
    if (o.type === 'group') return {
      CanonicalName: A.canonical(dn), CN: o.name, Created: dt(o.created), Description: nz(o.desc), DistinguishedName: dn, GroupCategory: o.category, GroupScope: o.scope, ManagedBy: null,
      MemberOf: memberOf, Members: o.members.map(id => A.byId(w, id)).filter(Boolean).map(A.dnOf), Modified: dt(o.modified), Name: o.name, ObjectClass: 'group', ObjectGUID: o.guid,
      SamAccountName: o.sam, SID: o.sid,
    };
    return {};
  }
  const DEFAULTS = {
    user: ['DistinguishedName', 'Enabled', 'GivenName', 'Name', 'ObjectClass', 'ObjectGUID', 'SamAccountName', 'SID', 'Surname', 'UserPrincipalName'],
    computer: ['DistinguishedName', 'DNSHostName', 'Enabled', 'Name', 'ObjectClass', 'ObjectGUID', 'SamAccountName', 'SID', 'UserPrincipalName'],
    group: ['DistinguishedName', 'GroupCategory', 'GroupScope', 'Name', 'ObjectClass', 'ObjectGUID', 'SamAccountName', 'SID'],
    principal: ['distinguishedName', 'name', 'objectClass', 'objectGUID', 'SamAccountName', 'SID'],
    account: ['AccountExpirationDate', 'DistinguishedName', 'Enabled', 'LastLogonDate', 'LockedOut', 'Name', 'ObjectClass', 'ObjectGUID', 'PasswordExpired', 'PasswordNeverExpires', 'SamAccountName', 'SID', 'UserPrincipalName'],
  };
  const ALIASES = { sn: 'Surname', mail: 'EmailAddress', telephonenumber: 'OfficePhone', physicaldeliveryofficename: 'Office', pwdlastset: 'PasswordLastSet', whencreated: 'Created',
    whenchanged: 'Modified', badpwdcount: 'BadLogonCount', samaccountname: 'SamAccountName', givenname: 'GivenName', displayname: 'DisplayName', member: 'Members', lockedout: 'LockedOut',
    useraccountcontrol: 'Enabled', operatingsystem: 'OperatingSystem', dnshostname: 'DNSHostName', l: 'City', cn: 'CN' };
  function canonProp(full, name) {
    const k = Object.keys(full).find(k => lc(k) === lc(name));
    if (k) return k;
    const a = ALIASES[lc(name)];
    return a && a in full ? a : null;
  }
  function view(w, o, props, shape) {
    const full = fullProps(w, o);
    shape = shape || o.type;
    let keys = DEFAULTS[shape].slice();
    const extra = [].concat(props == null ? [] : props).map(String).filter(Boolean);
    if (extra.some(p => p === '*')) keys = Object.keys(full);
    else for (const p of extra) {
      const k = canonProp(full, p);
      if (!k) throw new PSError('One or more properties are invalid.', 'InvalidArgument', `'${p}' isn't a property of a ${o.type}. Try -Properties * to see them all.`);
      if (!keys.some(x => lc(x) === lc(k))) keys.push(k);
    }
    keys.sort((a, b) => lc(a).localeCompare(lc(b)));
    const v = {};
    for (const k of keys) { const fk = Object.keys(full).find(x => lc(x) === lc(k)); v[k] = fk ? full[fk] : null; }
    hide(v, '__id', o.id); hide(v, '__type', 'AD' + o.type); hide(v, '__ad', true);
    return v;
  }
  function ouView(c) {
    const v = { City: null, Country: null, DistinguishedName: c.dn, LinkedGroupPolicyObjects: [], ManagedBy: null, Name: c.name, ObjectClass: 'organizationalUnit',
      ObjectGUID: guidFor(c.dn), PostalCode: null, State: null, StreetAddress: null };
    hide(v, '__cdn', c.dn); hide(v, '__type', 'ADOrganizationalUnit'); hide(v, '__ad', true);
    return v;
  }
  function guidFor(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); const x = (h >>> 0).toString(16).padStart(8, '0'); return `${x}-${x.slice(0, 4)}-4${x.slice(1, 4)}-a${x.slice(5, 8)}-${x}${x.slice(0, 4)}`; }

  // ---------------- formatting ----------------
  function cell(v) {
    if (v == null) return '';
    if (v instanceof Date) return fmtDate(v);
    if (typeof v === 'boolean') return v ? 'True' : 'False';
    if (Array.isArray(v)) { const s = v.slice(0, 4).map(cell); return '{' + s.join(', ') + (v.length > 4 ? '...' : '') + '}'; }
    if (v instanceof SecureString) return 'System.Security.SecureString';
    if (isObj(v)) return v.DistinguishedName || v.Name || '@{...}';
    return String(v);
  }
  function tableLines(objs, keys) {
    const c1 = v => { const x = cell(v); const i = x.indexOf('\n'); return i < 0 ? x : x.slice(0, i).replace(/\s+$/, '') + '...'; };
    const W = keys.map(k => Math.min(46, Math.max(k.length, ...objs.map(o => c1(getProp(o, k)).length))));
    const fit = (s, w) => s.length > w ? s.slice(0, w - 3) + '...' : s;
    const row = vals => vals.map((s, i) => i === keys.length - 1 ? s : fit(s, W[i]).padEnd(W[i])).join(' ').replace(/\s+$/, '');
    return ['', row(keys), row(keys.map(k => '-'.repeat(k.length))), ...objs.map(o => row(keys.map(k => c1(getProp(o, k))))), ''];
  }
  function listLines(objs, keys) {
    const out = [''];
    for (const o of objs) {
      const ks = keys || Object.keys(o);
      const kw = Math.max(...ks.map(k => k.length));
      for (const k of ks) { const v = cell(getProp(o, k)).split('\n'); out.push(k.padEnd(kw) + ' : ' + v[0]); for (const x of v.slice(1)) out.push(' '.repeat(kw + 3) + x); }
      out.push('');
    }
    return out;
  }
  function formatValues(values) {
    const lines = [];
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const keys = Object.keys(run[0]);
      if (run[0].__head) lines.push('', run[0].__head);
      if (run[0].__table) lines.push(...tableLines(run, run[0].__table));
      else if (keys.length <= 4 && !run[0].__ad) lines.push(...tableLines(run, keys)); else lines.push(...listLines(run));
      run = [];
    };
    for (const v of values) {
      if (v && v.__fmt) { flush(); lines.push(...v.lines); continue; }
      if (isObj(v)) {
        if (run.length && (Object.keys(run[0]).join() !== Object.keys(v).join() || run[0].__type !== v.__type)) flush();
        run.push(v); continue;
      }
      flush();
      if (v instanceof Date) lines.push('', longDate(v), '');
      else lines.push(str(v));
    }
    flush();
    while (lines.length && lines[lines.length - 1] === '' && lines[lines.length - 2] === '') lines.pop();
    return lines;
  }

  // ---------------- cmdlets ----------------
  const P = (type, pos, extra) => Object.assign({ type, pos }, extra || {});
  const COMMON = { Confirm: P('switch'), WhatIf: P('switch'), Verbose: P('switch'), ErrorAction: P('string'), Server: P('string'), Credential: P('any') };
  const CMDS = {};
  const ALIAS = {};
  function def(name, spec) { spec.name = name; spec.params = Object.assign({}, spec.params, COMMON); CMDS[lc(name)] = spec; (spec.aliases || []).forEach(a => ALIAS[lc(a)] = lc(name)); }

  function notFound(w, ident, type) {
    const s = ident && typeof ident === 'object' ? (ident.Name || ident.__id) : String(ident);
    let hint = '';
    if (/\s/.test(s) && type !== 'group') hint = `-Identity wants a logon name like bhopkins (not a display name) or a full DN. To search by name: Get-AD${type === 'computer' ? 'Computer' : 'User'} -Filter "Name -like '*${s.split(' ')[0]}*'"`;
    else {
      const pool = w.objects.filter(o => !type || o.type === type).map(o => o.type === 'computer' ? o.name : o.sam);
      const near = pool.find(x => lev(lc(x), lc(s)) <= 2);
      if (near) hint = `Did you mean '${near}'?`;
    }
    return new PSError(`Cannot find an object with identity: '${s}' under: '${A.ROOT}'.`, 'ObjectNotFound', hint);
  }
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
  const wrapAD = fn => { try { return fn(); } catch (e) { if (e instanceof A.ADError) throw new PSError(e.message, e.kind, e.hint); throw e; } };
  const need = (ctx, a, name) => { if (a[name] === undefined) throw new PSError(`Cannot validate argument on parameter '${name}'. The argument is null or empty.`, 'InvalidData'); return a[name]; };
  const list = v => v == null ? [] : Array.isArray(v) ? v.flat(Infinity) : [v];
  function checkBase(w, base) { if (base == null) return A.ROOT; const c = A.container(w, String(base)); if (!c) throw new PSError('Directory object not found', 'ObjectNotFound', 'SearchBase must be a full DN like OU=Bakery,OU=Staff,OU=Mochi Co,DC=mochi,DC=local'); return c.dn; }
  function getSecure(v, pname) {
    if (v instanceof SecureString) return v.v;
    throw new PSError(`Cannot bind parameter '${pname}'. Cannot convert the "${str(v)}" value of type "System.String" to type "System.Security.SecureString".`, 'InvalidArgument',
      `Wrap it: (ConvertTo-SecureString '${str(v) || 'Pa55word!'}' -AsPlainText -Force)`);
  }

  async function adGet(ctx, a, type, cmdName) {
    const w = ctx.w;
    if (a.Identity === undefined && a.Filter === undefined) a.Filter = await ctx.askParam(cmdName, 'Filter');
    if (a.Identity !== undefined) {
      const o = A.resolve(w, a.Identity, [type]);
      if (!o) throw notFound(w, a.Identity, type);
      A.read(w, o, 'ps');
      return [view(w, o, a.Properties)];
    }
    const pred = ctx.filterPred(a.Filter, type);
    const base = checkBase(w, a.SearchBase);
    const res = w.objects.filter(o => o.type === type && A.isUnder(o.parent, base) && pred(o));
    res.forEach(o => A.read(w, o, 'ps'));
    return res.map(o => view(w, o, a.Properties));
  }
  const resolveOr = (ctx, ident, types) => { const o = A.resolve(ctx.w, ident, types); if (!o) throw notFound(ctx.w, ident, types.length === 1 ? types[0] : 'user'); return o; };

  def('Get-ADUser', { params: { Identity: P('any', 0), Filter: P('filter'), Properties: P('list'), SearchBase: P('string'), SearchScope: P('string'), ResultSetSize: P('int') }, pipe: 'Identity',
    syn: 'Get-ADUser [-Identity] <logon name | DN> [-Properties <names>]\nGet-ADUser -Filter <filter> [-SearchBase <DN>] [-Properties <names>]',
    desc: 'Gets one user, or every user that matches a filter.', ex: ["Get-ADUser bhopkins -Properties LockedOut,Title", "Get-ADUser -Filter \"Department -eq 'Bakery'\""],
    run: (ctx, a) => adGet(ctx, a, 'user', 'Get-ADUser') });
  def('Get-ADComputer', { params: { Identity: P('any', 0), Filter: P('filter'), Properties: P('list'), SearchBase: P('string'), SearchScope: P('string') }, pipe: 'Identity',
    syn: 'Get-ADComputer [-Identity] <name> [-Properties <names>]\nGet-ADComputer -Filter <filter> [-SearchBase <DN>]', desc: 'Gets computer accounts.',
    ex: ["Get-ADComputer LAPTOP-07 -Properties Description", "Get-ADComputer -Filter \"Name -like 'LAPTOP-*'\""], run: (ctx, a) => adGet(ctx, a, 'computer', 'Get-ADComputer') });
  def('Get-ADGroup', { params: { Identity: P('any', 0), Filter: P('filter'), Properties: P('list'), SearchBase: P('string') }, pipe: 'Identity',
    syn: 'Get-ADGroup [-Identity] <name> [-Properties <names>]\nGet-ADGroup -Filter <filter>', desc: 'Gets groups.', ex: ["Get-ADGroup -Filter \"Name -like 'FS-*'\"", "Get-ADGroup GG-Bakery -Properties Members"],
    run: (ctx, a) => adGet(ctx, a, 'group', 'Get-ADGroup') });
  def('Get-ADOrganizationalUnit', { params: { Identity: P('any', 0), Filter: P('filter'), SearchBase: P('string'), Properties: P('list') }, pipe: 'Identity',
    syn: 'Get-ADOrganizationalUnit -Filter <filter>', desc: 'Gets OUs (the folders accounts live in). Handy for copying a DN.', ex: ['Get-ADOrganizationalUnit -Filter * | Select-Object DistinguishedName'],
    run: async (ctx, a) => {
      const w = ctx.w;
      if (a.Identity !== undefined) { const c = A.resolve(w, a.Identity, ['ou']); if (!c || !c.dn) throw notFound(w, a.Identity, 'ou'); return [ouView(c)]; }
      if (a.Filter === undefined) a.Filter = await ctx.askParam('Get-ADOrganizationalUnit', 'Filter');
      const base = checkBase(w, a.SearchBase);
      const pred = ctx.filterPred(a.Filter, 'ou');
      return w.containers.filter(c => c.kind === 'ou' && A.isUnder(c.dn, base) && pred(c)).map(ouView);
    } });
  def('Get-ADDomain', { params: { Identity: P('any', 0) }, syn: 'Get-ADDomain', desc: 'Shows facts about the domain.', ex: ['Get-ADDomain'],
    run: () => { const v = { ComputersContainer: A.OU.computers, DistinguishedName: A.ROOT, DNSRoot: A.DOMAIN, DomainMode: 'Windows2025Domain', Forest: A.DOMAIN, InfrastructureMaster: 'DC01.' + A.DOMAIN, Name: 'mochi', NetBIOSName: A.NETBIOS, PDCEmulator: 'DC01.' + A.DOMAIN, UsersContainer: A.OU.users }; hide(v, '__ad', true); return [v]; } });

  def('Set-ADUser', { params: { Identity: P('any', 0), Title: P('string'), Department: P('string'), Description: P('string'), Office: P('string'), OfficePhone: P('string'), EmailAddress: P('string'),
    GivenName: P('string'), Surname: P('string'), DisplayName: P('string'), Company: P('string'), Manager: P('any'), UserPrincipalName: P('string'), ChangePasswordAtLogon: P('bool'),
    Enabled: P('bool'), Clear: P('list'), Replace: P('hash'), PassThru: P('switch') }, pipe: 'Identity',
    syn: 'Set-ADUser [-Identity] <logon name> [-Title <text>] [-Department <text>] [-Description <text>] [-ChangePasswordAtLogon <$true|$false>] [-Clear <attribute>]',
    desc: 'Changes properties of a user.', ex: ["Set-ADUser mwhiskers -Title 'Shift Lead'", 'Set-ADUser pribbitson -ChangePasswordAtLogon $true', 'Set-ADUser dbao -Clear Description'],
    run: (ctx, a) => {
      const o = resolveOr(ctx, need(ctx, a, 'Identity'), ['user']);
      const map = { Title: 'title', Department: 'dept', Description: 'desc', Office: 'office', OfficePhone: 'phone', EmailAddress: 'email', GivenName: 'given', Surname: 'surname', DisplayName: 'display', Company: 'company', Manager: 'manager', UserPrincipalName: 'upn' };
      const ldap = { title: 'title', department: 'dept', description: 'desc', physicaldeliveryofficename: 'office', office: 'office', telephonenumber: 'phone', officephone: 'phone', mail: 'email', emailaddress: 'email', givenname: 'given', sn: 'surname', surname: 'surname', displayname: 'display', company: 'company', manager: 'manager', userprincipalname: 'upn' };
      const attrs = {};
      for (const k in map) if (a[k] !== undefined) attrs[map[k]] = a[k] == null ? '' : (k === 'Manager' && isObj(a[k]) ? a[k].__id || a[k].SamAccountName : str(a[k]));
      if (a.ChangePasswordAtLogon !== undefined) attrs.mustChange = a.ChangePasswordAtLogon;
      for (const c of list(a.Clear)) { const m = ldap[lc(c)]; if (!m) throw new PSError(`The specified directory service attribute or value does not exist`, 'InvalidArgument', `Try one of: Description, Title, Department, Office, Company`); attrs[m] = ''; }
      if (a.Replace) for (const k in a.Replace) { const m = ldap[lc(k)]; if (!m) throw new PSError('The specified directory service attribute or value does not exist', 'InvalidArgument'); attrs[m] = str(a.Replace[k]); }
      wrapAD(() => { A.setAttrs(ctx.w, o, attrs, 'ps'); if (a.Enabled !== undefined) A.setEnabled(ctx.w, o, a.Enabled, 'ps'); });
      return a.PassThru ? [view(ctx.w, o)] : [];
    } });
  def('Set-ADComputer', { params: { Identity: P('any', 0), Description: P('string'), Enabled: P('bool'), Location: P('string'), PassThru: P('switch') }, pipe: 'Identity',
    syn: 'Set-ADComputer [-Identity] <name> [-Description <text>] [-Enabled <$true|$false>]', desc: 'Changes properties of a computer account.', ex: ["Set-ADComputer LAPTOP-07 -Description 'LOST'"],
    run: (ctx, a) => {
      const o = resolveOr(ctx, need(ctx, a, 'Identity'), ['computer']);
      wrapAD(() => { if (a.Description !== undefined) A.setAttrs(ctx.w, o, { desc: a.Description == null ? '' : str(a.Description) }, 'ps'); if (a.Enabled !== undefined) A.setEnabled(ctx.w, o, a.Enabled, 'ps'); });
      return a.PassThru ? [view(ctx.w, o)] : [];
    } });
  def('New-ADUser', { params: { Name: P('string', 0), GivenName: P('string'), Surname: P('string'), SamAccountName: P('string'), UserPrincipalName: P('string'), DisplayName: P('string'), Path: P('string'),
    AccountPassword: P('any'), Enabled: P('bool'), ChangePasswordAtLogon: P('bool'), Title: P('string'), Department: P('string'), Description: P('string'), EmailAddress: P('string'),
    Office: P('string'), OfficePhone: P('string'), Company: P('string'), Manager: P('any'), PassThru: P('switch') },
    syn: 'New-ADUser [-Name] <full name> -SamAccountName <logon> -UserPrincipalName <logon@mochi.local> -Path <OU DN>\n  -AccountPassword <SecureString> -Enabled $true [-ChangePasswordAtLogon $true] [-GivenName] [-Surname] [-Title] [-Department]',
    desc: 'Creates a user. Accounts start DISABLED unless you add -Enabled $true (and that needs a password).',
    ex: ["New-ADUser -Name 'Toffee Crumble' -SamAccountName tcrumble -Path 'OU=Bakery,OU=Staff,OU=Mochi Co,DC=mochi,DC=local' -AccountPassword $pw -Enabled $true"],
    run: async (ctx, a) => {
      if (a.Name === undefined) a.Name = await ctx.askParam('New-ADUser', 'Name');
      const spec = { name: a.Name, given: a.GivenName, surname: a.Surname, sam: a.SamAccountName, upn: a.UserPrincipalName, display: a.DisplayName, parent: a.Path, enabled: a.Enabled, mustChange: a.ChangePasswordAtLogon,
        title: a.Title, dept: a.Department, desc: a.Description, email: a.EmailAddress, office: a.Office, phone: a.OfficePhone, company: a.Company, manager: a.Manager && isObj(a.Manager) ? a.Manager.__id : a.Manager };
      if (a.AccountPassword !== undefined && a.AccountPassword !== null) spec.pwd = getSecure(a.AccountPassword, 'AccountPassword');
      if (a.Path !== undefined && !/=/.test(a.Path)) throw new PSError('The object name has bad syntax', 'InvalidArgument', "-Path needs a full DN like 'OU=Bakery,OU=Staff,OU=Mochi Co,DC=mochi,DC=local'");
      const u = wrapAD(() => A.createUser(ctx.w, spec, 'ps'));
      if (!spec.upn) ctx.tip('This user has no UserPrincipalName, so they can\'t sign in as name@mochi.local. Add -UserPrincipalName next time (or Set-ADUser -UserPrincipalName).');
      return a.PassThru ? [view(ctx.w, u)] : [];
    } });
  def('New-ADGroup', { params: { Name: P('string', 0), GroupScope: P('string', 1), GroupCategory: P('string'), Path: P('string'), Description: P('string'), SamAccountName: P('string'), PassThru: P('switch') },
    syn: 'New-ADGroup [-Name] <name> [-GroupScope] <Global|DomainLocal|Universal> [-Path <OU DN>]', desc: 'Creates a group.', ex: ["New-ADGroup -Name GG-Test -GroupScope Global -Path 'OU=Groups,OU=Mochi Co,DC=mochi,DC=local'"],
    run: async (ctx, a) => {
      const w = ctx.w;
      if (a.Name === undefined) a.Name = await ctx.askParam('New-ADGroup', 'Name');
      if (a.GroupScope === undefined) a.GroupScope = await ctx.askParam('New-ADGroup', 'GroupScope');
      const scope = ['Global', 'DomainLocal', 'Universal'].find(s => lc(s) === lc(a.GroupScope));
      if (!scope) throw new PSError(`Cannot bind parameter 'GroupScope'. Cannot convert value "${a.GroupScope}" to type "Microsoft.ActiveDirectory.Management.ADGroupScope".`, 'InvalidArgument', 'Use Global, DomainLocal or Universal.');
      const parent = a.Path ? A.container(w, a.Path) : A.container(w, A.OU.users);
      if (!parent) throw new PSError('Directory object not found', 'ObjectNotFound');
      if (w.objects.some(o => lc(o.sam) === lc(a.Name))) throw new PSError('The specified group already exists', 'ResourceExists');
      const g = { id: 'g:' + lc(a.Name), type: 'group', name: a.Name, sam: a.SamAccountName || a.Name, parent: parent.dn, scope, category: 'Security', desc: a.Description || '', members: [], guid: guidFor(a.Name + Date.now()), sid: `${w.sidBase}-${w.rid++}`, created: Date.now(), modified: Date.now() };
      w.objects.push(g); w.log.push({ t: Date.now(), op: 'create', id: g.id, by: 'ps' });
      return a.PassThru ? [view(w, g)] : [];
    } });
  function removeCmd(name, type) {
    def(name, { params: { Identity: P('any', 0) }, pipe: 'Identity', syn: `${name} [-Identity] <${type === 'computer' ? 'name' : 'logon name'}> [-Confirm:$false]`,
      desc: `Deletes a ${type} for good. It asks first (add -Confirm:$false to skip asking).`, ex: [`${name} ${type === 'user' ? 'tempadmin' : type === 'group' ? 'GG-Test' : 'LAPTOP-06'}`],
      run: async (ctx, a) => {
        const o = resolveOr(ctx, need(ctx, a, 'Identity'), [type]);
        if (!(await ctx.confirm(a, 'Remove', A.dnOf(o)))) return [];
        wrapAD(() => A.remove(ctx.w, o, 'ps'));
        return [];
      } });
  }
  removeCmd('Remove-ADUser', 'user'); removeCmd('Remove-ADComputer', 'computer'); removeCmd('Remove-ADGroup', 'group');

  function accountCmd(name, desc, fn) {
    def(name, { params: { Identity: P('any', 0), PassThru: P('switch') }, pipe: 'Identity', syn: `${name} [-Identity] <logon name | computer$>`, desc, ex: [`${name} ${name.startsWith('Unlock') ? 'bhopkins' : name.startsWith('Enable') ? 'dbao' : "'LAPTOP-07$'"}`],
      run: (ctx, a) => {
        const o = resolveOr(ctx, need(ctx, a, 'Identity'), ['user', 'computer']);
        wrapAD(() => fn(ctx.w, o));
        return a.PassThru ? [view(ctx.w, o)] : [];
      } });
  }
  accountCmd('Unlock-ADAccount', 'Unlocks an account that AD locked after too many wrong passwords. The password stays the same.', (w, o) => A.unlock(w, o, 'ps'));
  accountCmd('Enable-ADAccount', 'Turns an account on.', (w, o) => A.setEnabled(w, o, true, 'ps'));
  accountCmd('Disable-ADAccount', 'Turns an account off. Nobody can sign in with it, but it still exists.', (w, o) => A.setEnabled(w, o, false, 'ps'));

  def('Set-ADAccountPassword', { params: { Identity: P('any', 0), NewPassword: P('any'), OldPassword: P('any'), Reset: P('switch'), PassThru: P('switch') }, pipe: 'Identity',
    syn: 'Set-ADAccountPassword [-Identity] <logon name> -Reset -NewPassword <SecureString>',
    desc: 'Sets a new password. Use -Reset when you (the admin) don\'t know the old one. It does NOT unlock the account.',
    ex: ["Set-ADAccountPassword pribbitson -Reset -NewPassword (ConvertTo-SecureString 'Sprinkles#26' -AsPlainText -Force)"],
    run: async (ctx, a) => {
      const o = resolveOr(ctx, need(ctx, a, 'Identity'), ['user', 'computer']);
      if (!a.Reset) {
        const old = a.OldPassword !== undefined ? getSecure(a.OldPassword, 'OldPassword') : await ctx.ask(`Please enter the current password for '${A.dnOf(o)}'\nPassword`, true);
        if (o.type === 'user' && old !== o.pwd) throw new PSError('The specified network password is not correct.', 'InvalidOperation', 'You don\'t know their old password, and that\'s normal! Admins use -Reset instead.');
      }
      let np;
      if (a.NewPassword !== undefined) np = getSecure(a.NewPassword, 'NewPassword');
      else {
        np = await ctx.ask(`Please enter the desired password for '${A.dnOf(o)}'\nPassword`, true);
        const again = await ctx.ask('Repeat Password', true);
        if (np !== again) throw new PSError('The passwords you typed do not match.', 'InvalidData');
      }
      // Like real AD: a reset stamps pwdLastSet, which clears "must change at next logon".
      wrapAD(() => A.setPassword(ctx.w, o, np, { mustChange: false }, 'ps'));
      if (o.type === 'user' && o.locked) ctx.tip(`${o.name} is still locked out. A password reset doesn't unlock. Run Unlock-ADAccount ${o.sam} too.`);
      return a.PassThru ? [view(ctx.w, o)] : [];
    } });

  def('Search-ADAccount', { params: { LockedOut: P('switch'), AccountDisabled: P('switch'), PasswordNeverExpires: P('switch'), PasswordExpired: P('switch'), AccountInactive: P('switch'),
    UsersOnly: P('switch'), ComputersOnly: P('switch'), SearchBase: P('string') },
    syn: 'Search-ADAccount -LockedOut | -AccountDisabled | -PasswordExpired [-UsersOnly | -ComputersOnly] [-SearchBase <DN>]',
    desc: 'Finds accounts in a certain state, like everyone who is locked out.', ex: ['Search-ADAccount -LockedOut -UsersOnly', 'Search-ADAccount -LockedOut | Unlock-ADAccount', 'Search-ADAccount -AccountDisabled -ComputersOnly'],
    run: (ctx, a) => {
      const w = ctx.w;
      const modes = ['LockedOut', 'AccountDisabled', 'PasswordNeverExpires', 'PasswordExpired', 'AccountInactive'].filter(k => a[k]);
      if (modes.length !== 1) throw new PSError('Parameter set cannot be resolved using the specified named parameters.', 'InvalidArgument', 'Pick one: -LockedOut, -AccountDisabled, -PasswordExpired, -PasswordNeverExpires or -AccountInactive');
      const base = checkBase(w, a.SearchBase);
      const types = a.UsersOnly ? ['user'] : a.ComputersOnly ? ['computer'] : ['user', 'computer'];
      const pool = w.objects.filter(o => types.includes(o.type) && A.isUnder(o.parent, base));
      pool.forEach(o => A.read(w, o, 'ps'));
      const m = modes[0];
      const hit = o => m === 'LockedOut' ? o.type === 'user' && o.locked : m === 'AccountDisabled' ? !o.enabled : m === 'PasswordNeverExpires' ? !!o.neverExpires : m === 'PasswordExpired' ? !!o.mustChange : (o.lastLogon && Date.now() - o.lastLogon > 90 * 864e5) || !o.lastLogon;
      return pool.filter(hit).map(o => {
        const f = fullProps(w, o);
        const v = {};
        for (const k of DEFAULTS.account) v[k] = k === 'LockedOut' ? !!o.locked : k === 'PasswordExpired' ? !!o.mustChange : k === 'PasswordNeverExpires' ? !!o.neverExpires : (k in f ? f[k] : null);
        hide(v, '__id', o.id); hide(v, '__type', 'ADAccount'); hide(v, '__ad', true);
        return v;
      });
    } });

  const principalView = (w, o) => {
    const f = fullProps(w, o), v = {};
    v.distinguishedName = f.DistinguishedName; v.name = o.name; v.objectClass = o.type; v.objectGUID = o.guid; v.SamAccountName = o.sam; v.SID = o.sid;
    hide(v, '__id', o.id); hide(v, '__type', 'ADPrincipal'); hide(v, '__ad', true);
    return v;
  };
  def('Get-ADGroupMember', { params: { Identity: P('any', 0), Recursive: P('switch') }, pipe: 'Identity', syn: 'Get-ADGroupMember [-Identity] <group> [-Recursive]',
    desc: 'Lists who is in a group.', ex: ["Get-ADGroupMember 'Domain Admins' | Select-Object name", 'Get-ADGroupMember GG-Bakery'],
    run: async (ctx, a) => {
      if (a.Identity === undefined) a.Identity = await ctx.askParam('Get-ADGroupMember', 'Identity');
      const g = resolveOr(ctx, a.Identity, ['group']);
      A.read(ctx.w, g, 'ps');
      const ms = A.membersOf(ctx.w, g, !!a.Recursive);
      if (g.id === 'g:domain users') ms.length = ms.length; // primary group members are real here
      ms.forEach(m => A.read(ctx.w, m, 'ps'));
      return ms.map(m => principalView(ctx.w, m));
    } });
  def('Get-ADPrincipalGroupMembership', { params: { Identity: P('any', 0) }, pipe: 'Identity', syn: 'Get-ADPrincipalGroupMembership [-Identity] <logon name>',
    desc: 'Lists every group a user (or computer) is in.', ex: ['Get-ADPrincipalGroupMembership wquackley | Select-Object Name'],
    run: async (ctx, a) => {
      if (a.Identity === undefined) a.Identity = await ctx.askParam('Get-ADPrincipalGroupMembership', 'Identity');
      const o = resolveOr(ctx, a.Identity, ['user', 'computer', 'group']);
      A.read(ctx.w, o, 'ps');
      const gs = A.groupsOf(ctx.w, o.id).sort((x, y) => (y.id === A.primaryGroupId(o)) - (x.id === A.primaryGroupId(o)));
      return gs.map(g => { const v = view(ctx.w, g); return v; });
    } });
  function memberCmd(name, remove) {
    def(name, { params: { Identity: P('any', 0), Members: P('list', 1), PassThru: P('switch') }, pipe: 'Identity',
      syn: `${name} [-Identity] <group> [-Members] <logon name>[,<logon name>...]`, desc: remove ? 'Takes people out of a group. It asks first.' : 'Puts people into a group.',
      ex: [remove ? "Remove-ADGroupMember 'Domain Admins' -Members someone -Confirm:$false" : 'Add-ADGroupMember GG-ShiftLeads -Members mwhiskers'],
      run: async (ctx, a) => {
        const w = ctx.w;
        const g = resolveOr(ctx, need(ctx, a, 'Identity'), ['group']);
        if (a.Members === undefined) a.Members = await ctx.askParam(name, 'Members');
        const ms = list(a.Members).map(m => { const o = A.resolve(w, m, ['user', 'group', 'computer']); if (!o) throw notFound(w, m, 'user'); return o; });
        if (remove && !(await ctx.confirm(a, 'Set', A.dnOf(g)))) return [];
        wrapAD(() => ms.forEach(m => remove ? A.removeMember(w, g, m, 'ps') : A.addMember(w, g, m, 'ps')));
        return a.PassThru ? [view(w, g)] : [];
      } });
  }
  memberCmd('Add-ADGroupMember', false); memberCmd('Remove-ADGroupMember', true);
  function principalCmd(name, remove) {
    def(name, { params: { Identity: P('any', 0), MemberOf: P('list', 1), PassThru: P('switch') }, pipe: 'Identity',
      syn: `${name} [-Identity] <logon name> [-MemberOf] <group>[,<group>...]`, desc: remove ? 'Takes one user out of several groups. It asks first.' : 'Adds one user to several groups at once.',
      ex: [`${name} ndashwood -MemberOf GG-Delivery,VPN-Users`],
      run: async (ctx, a) => {
        const w = ctx.w;
        const o = resolveOr(ctx, need(ctx, a, 'Identity'), ['user', 'computer', 'group']);
        if (a.MemberOf === undefined) a.MemberOf = await ctx.askParam(name, 'MemberOf');
        const gs = list(a.MemberOf).map(g => { const x = A.resolve(w, g, ['group']); if (!x) throw notFound(w, g, 'group'); return x; });
        if (remove && !(await ctx.confirm(a, 'Set', A.dnOf(o)))) return [];
        wrapAD(() => gs.forEach(g => remove ? A.removeMember(w, g, o, 'ps') : A.addMember(w, g, o, 'ps')));
        return a.PassThru ? [view(w, o)] : [];
      } });
  }
  principalCmd('Add-ADPrincipalGroupMembership', false); principalCmd('Remove-ADPrincipalGroupMembership', true);

  def('Move-ADObject', { params: { Identity: P('any', 0), TargetPath: P('string', 1), PassThru: P('switch') }, pipe: 'Identity',
    syn: 'Move-ADObject [-Identity] <DN or GUID> [-TargetPath] <OU DN>',
    desc: 'Moves an object to another OU. It needs a DN, so the easy way is to pipe the object in.',
    ex: ["Get-ADUser wquackley | Move-ADObject -TargetPath 'OU=Disabled Accounts,OU=Mochi Co,DC=mochi,DC=local'"],
    run: async (ctx, a) => {
      const w = ctx.w;
      const id = need(ctx, a, 'Identity');
      const o = A.resolve(w, id, ['user', 'computer', 'group'], { dnOnly: true });
      if (!o) {
        const e = notFound(w, id, 'user');
        if (typeof id === 'string' && !id.includes('=')) e.hint = `Move-ADObject only understands a DN or GUID. Pipe it instead: Get-ADUser ${id} | Move-ADObject -TargetPath '...'  (for a computer: Get-ADComputer ${id} | ...)`;
        throw e;
      }
      if (a.TargetPath === undefined) a.TargetPath = await ctx.askParam('Move-ADObject', 'TargetPath');
      wrapAD(() => A.move(w, o, a.TargetPath, 'ps'));
      return a.PassThru ? [view(w, o)] : [];
    } });

  def('ConvertTo-SecureString', { params: { String: P('string', 0), AsPlainText: P('switch'), Force: P('switch'), Key: P('any') }, pipe: 'String',
    syn: "ConvertTo-SecureString [-String] '<text>' -AsPlainText -Force", desc: 'Turns plain text into a SecureString, which is what password parameters want.',
    ex: ["$pw = ConvertTo-SecureString 'Sprinkles#26' -AsPlainText -Force"],
    run: (ctx, a) => {
      if (a.String === undefined) throw new PSError("Cannot bind argument to parameter 'String' because it is null.", 'InvalidData');
      if (!a.AsPlainText) throw new PSError('Input string was not in a correct format.', 'InvalidArgument', 'For typed text add -AsPlainText -Force');
      if (!a.Force) throw new PSError('The system cannot protect plain text input. To suppress this warning and convert the plain text to a SecureString, reissue the command specifying the Force parameter.', 'InvalidArgument');
      return [new SecureString(a.String)];
    } });
  def('Read-Host', { params: { Prompt: P('string', 0), AsSecureString: P('switch'), MaskInput: P('switch') }, syn: 'Read-Host [[-Prompt] <text>] [-AsSecureString]', desc: 'Asks you to type something. With -AsSecureString it hides what you type.',
    ex: ["$pw = Read-Host 'New password' -AsSecureString"],
    run: async (ctx, a) => { const v = await ctx.ask(a.Prompt === undefined ? '' : str(a.Prompt), !!(a.AsSecureString || a.MaskInput)); return [a.AsSecureString ? new SecureString(v) : v]; } });

  // ---- pipeline helpers ----
  def('Select-Object', { aliases: ['select'], params: { Property: P('list', 0), First: P('int'), Last: P('int'), ExpandProperty: P('string'), Unique: P('switch'), Skip: P('int') }, all: true,
    syn: 'Select-Object [-Property] <names> [-First <n>] [-ExpandProperty <name>]', desc: 'Keeps only the properties (or items) you want.', ex: ['Get-ADUser -Filter * | Select-Object Name,Enabled', 'Get-ADUser -Filter * | Select-Object -First 3'],
    run: (ctx, a, input) => {
      let items = input.slice();
      if (a.Skip) items = items.slice(a.Skip);
      if (a.First !== undefined) items = items.slice(0, a.First);
      if (a.Last !== undefined) items = items.slice(-a.Last);
      if (a.ExpandProperty) { const out = []; for (const it of items) { const v = ctx.prop(it, a.ExpandProperty); if (v === undefined) throw new PSError(`Property "${a.ExpandProperty}" cannot be found.`, 'InvalidArgument'); out.push(...list(v)); } return out; }
      if (a.Property === undefined) return items;
      const props = list(a.Property).map(String);
      const out = items.map(it => {
        if (!isObj(it)) { const o = {}; for (const p of props) o[p] = null; return o; }
        if (props.includes('*')) { const o = Object.assign({}, it); return o; }
        const o = {};
        for (const p of props) { const k = Object.keys(it).find(k => lc(k) === lc(p)); o[k || p] = k ? it[k] : (ctx.missing(it, p), null); }
        return o;
      });
      return a.Unique ? out.filter((o, i) => out.findIndex(x => JSON.stringify(x) === JSON.stringify(o)) === i) : out;
    } });
  def('Where-Object', { aliases: ['where', '?'], raw: true, all: true, syn: "Where-Object { $_.Property -eq 'value' }\nWhere-Object Property -eq 'value'", desc: 'Keeps only the items that match.',
    ex: ["Get-ADUser -Filter * -Properties Department | Where-Object Department -eq 'Bakery'", 'Get-ADPrincipalGroupMembership wquackley | Where-Object { $_.Name -ne \'Domain Users\' }'],
    run: (ctx, args, input) => {
      let ast;
      if (args[0] && args[0].t === 'block') ast = parseExpr(tokenize(args[0].text));
      else if (args[0] && args[0].t === 'param' && /^filterscript$/i.test(args[0].name) && args[1] && args[1].t === 'block') ast = parseExpr(tokenize(args[1].text));
      else if (args[0] && (args[0].t === 'word' || args[0].t === 'str')) ast = parseExpr([{ t: 'var', name: '_', path: [args[0].v] }, ...args.slice(1)]);
      else throw new PSError('Where-Object needs a condition, like { $_.Enabled -eq $false }', 'InvalidArgument');
      return input.filter(it => truthy(ctx.evalAst(ast, it)));
    } });
  def('ForEach-Object', { aliases: ['foreach', '%'], raw: true, all: true, syn: 'ForEach-Object { <commands using $_> }', desc: 'Runs commands once for every item. $_ is the current item.',
    ex: ['Search-ADAccount -LockedOut | ForEach-Object { Unlock-ADAccount $_ }'],
    run: async (ctx, args, input) => {
      const out = [];
      if (args[0] && args[0].t === 'block') { for (const it of input) out.push(...await ctx.runBlock(args[0].text, it)); return out; }
      if (args[0] && args[0].t === 'word') return input.map(it => ctx.prop(it, args[0].v)).flat();
      throw new PSError('ForEach-Object needs a script block, like { $_.Name }', 'InvalidArgument');
    } });
  def('Sort-Object', { aliases: ['sort'], params: { Property: P('list', 0), Descending: P('switch'), Unique: P('switch') }, all: true, syn: 'Sort-Object [[-Property] <name>] [-Descending]', desc: 'Sorts items.', ex: ['Get-ADUser -Filter * | Sort-Object Name'],
    run: (ctx, a, input) => {
      const ps = list(a.Property);
      const key = it => ps.length ? ctx.prop(it, ps[0]) : it;
      const out = input.slice().sort((x, y) => order(key(x), key(y)));
      if (a.Descending) out.reverse();
      return out;
    } });
  def('Measure-Object', { aliases: ['measure'], params: { Property: P('string', 0) }, all: true, syn: 'Measure-Object', desc: 'Counts items.', ex: ['Search-ADAccount -LockedOut | Measure-Object'],
    run: (ctx, a, input) => [{ __fmt: true, lines: ['', 'Count    : ' + input.length, 'Average  : ', 'Sum      : ', 'Maximum  : ', 'Minimum  : ', 'Property : ' + (a.Property || ''), ''] }] });
  def('Format-Table', { aliases: ['ft'], params: { Property: P('list', 0), AutoSize: P('switch'), Wrap: P('switch') }, all: true, syn: 'Format-Table [[-Property] <names>] [-AutoSize]', desc: 'Shows items as a table.', ex: ['Get-ADUser -Filter * | Format-Table Name,Enabled'],
    run: (ctx, a, input) => {
      if (!input.length) return [];
      const objs = input.filter(isObj);
      let keys = a.Property !== undefined ? list(a.Property).map(String) : Object.keys(objs[0] || {});
      if (keys.includes('*')) keys = Object.keys(objs[0] || {});
      keys = keys.map(p => { const k = Object.keys(objs[0] || {}).find(k => lc(k) === lc(p)); if (!k) ctx.missing(objs[0], p); return k || p; });
      return [{ __fmt: true, lines: tableLines(objs, keys) }];
    } });
  def('Format-List', { aliases: ['fl'], params: { Property: P('list', 0) }, all: true, syn: 'Format-List [[-Property] <names>]', desc: 'Shows items as a list.', ex: ['Get-ADUser bhopkins -Properties * | Format-List'],
    run: (ctx, a, input) => {
      const objs = input.filter(isObj);
      if (!objs.length) return input;
      let keys = a.Property !== undefined ? list(a.Property).map(String) : null;
      if (keys && keys.includes('*')) keys = null;
      if (keys) keys = keys.map(p => { const k = Object.keys(objs[0]).find(k => lc(k) === lc(p)); if (!k) ctx.missing(objs[0], p); return k || p; });
      return [{ __fmt: true, lines: listLines(objs, keys) }];
    } });
  def('Write-Host', { params: { Object: P('list', 0), ForegroundColor: P('string'), NoNewline: P('switch') }, syn: 'Write-Host <text>', desc: 'Prints text.', ex: ["Write-Host 'hello!'"],
    run: (ctx, a) => { ctx.out(list(a.Object).map(str).join(' '), 'out'); return []; } });
  def('Write-Output', { aliases: ['echo', 'write'], params: { InputObject: P('list', 0) }, syn: 'Write-Output <value>', desc: 'Sends values down the pipeline.', ex: ["Write-Output 'hi'"],
    run: (ctx, a) => list(a.InputObject) });
  def('Clear-Host', { aliases: ['cls', 'clear'], syn: 'Clear-Host', desc: 'Clears the screen.', ex: ['cls'], run: ctx => { ctx.host.clear(); return []; } });
  def('Get-Date', { params: { Format: P('string') }, syn: 'Get-Date', desc: 'Shows the date and time.', ex: ['Get-Date'], run: (ctx, a) => [a.Format ? fmtDate(new Date()) : new Date()] });
  def('whoami', { syn: 'whoami', desc: 'Shows who you are signed in as.', ex: ['whoami'], run: () => ['mochi\\administrator'] });
  def('hostname', { syn: 'hostname', desc: 'Shows this server\'s name.', ex: ['hostname'], run: () => ['DC01'] });
  def('ipconfig', { syn: 'ipconfig', desc: 'Shows network settings.', ex: ['ipconfig'],
    run: () => [{ __fmt: true, lines: ['', 'Windows IP Configuration', '', '', 'Ethernet adapter Ethernet:', '', '   Connection-specific DNS Suffix  . : mochi.local', '   IPv4 Address. . . . . . . . . . . : 10.0.0.10', '   Subnet Mask . . . . . . . . . . . : 255.255.255.0', '   Default Gateway . . . . . . . . . : 10.0.0.1', ''] }] });
  def('Import-Module', { params: { Name: P('string', 0) }, syn: 'Import-Module ActiveDirectory', desc: 'Loads a module. ActiveDirectory is already loaded here.', ex: ['Import-Module ActiveDirectory'], run: () => [] });
  def('Set-Location', { aliases: ['cd', 'chdir'], params: { Path: P('string', 0) }, syn: 'cd <folder>', desc: 'Changes folder (there\'s only one folder here).', ex: ['cd ~'], run: () => [] });
  const FILES = { 'notes.txt': "Kiwi's cheat sheet (hoo!)\n\nFind a user ........ Get-ADUser bhopkins -Properties *\nWho is locked out .. Search-ADAccount -LockedOut -UsersOnly\nUnlock ............. Unlock-ADAccount bhopkins\nReset password ..... Set-ADAccountPassword x -Reset -NewPassword $pw\nMust change pwd .... Set-ADUser x -ChangePasswordAtLogon $true\nGroups of a user ... Get-ADPrincipalGroupMembership x | Select Name\nAdd to group ....... Add-ADGroupMember GroupName -Members x\nMove ............... Get-ADUser x | Move-ADObject -TargetPath 'OU=...'\nOU paths ........... Get-ADOrganizationalUnit -Filter * | Select DistinguishedName\n\nTab completes names. Up arrow repeats. 'help' lists everything.", 'todo.txt': '- water the server room plant\n- remind Biscuit: laptops do NOT go on the bus\n- teach the new intern PowerShell <3' };
  def('Get-ChildItem', { aliases: ['ls', 'dir', 'gci'], params: { Path: P('string', 0) }, syn: 'ls', desc: 'Lists files.', ex: ['ls'],
    run: () => [{ __fmt: true, lines: ['', '    Directory: C:\\Users\\Administrator', '', 'Mode                 LastWriteTime         Length Name', '----                 -------------         ------ ----', 'd-r---         12/1/2026   9:00 AM                Desktop', 'd-r---         12/1/2026   9:00 AM                Documents', '-a----         12/1/2026   9:12 AM            612 notes.txt', '-a----         12/3/2026   4:20 PM            118 todo.txt', ''] }] });
  def('Get-Content', { aliases: ['cat', 'type', 'gc'], params: { Path: P('string', 0) }, syn: 'cat <file>', desc: 'Shows what\'s in a file.', ex: ['cat notes.txt'],
    run: (ctx, a) => { const f = FILES[lc(String(a.Path || '')).replace(/^\.\\/, '')]; if (!f) throw new PSError(`Cannot find path 'C:\\Users\\Administrator\\${a.Path || ''}' because it does not exist.`, 'ObjectNotFound', 'Try: cat notes.txt'); return f.split('\n'); } });
  def('exit', { syn: 'exit', desc: 'Closes PowerShell.', ex: ['exit'], run: ctx => { ctx.host.exit && ctx.host.exit(); return []; } });
  def('Get-Command', { aliases: ['gcm'], params: { Name: P('string', 0), Module: P('string') }, syn: 'Get-Command [-Module ActiveDirectory]', desc: 'Lists commands this server knows.', ex: ['Get-Command -Module ActiveDirectory'],
    run: (ctx, a) => {
      let names = Object.values(CMDS).map(c => c.name).sort();
      if (a.Module) names = names.filter(n => /-AD/.test(n));
      if (a.Name) names = names.filter(n => wild(a.Name).test(n));
      return names.map(n => { const v = { CommandType: /-/.test(n) ? 'Cmdlet' : 'Application', Name: n, Version: /-AD/.test(n) ? '1.0.1.0' : '', Source: /-AD/.test(n) ? 'ActiveDirectory' : '' }; return v; });
    } });
  def('Get-Help', { aliases: ['help', 'man'], params: { Name: P('string', 0), Examples: P('switch'), Full: P('switch') }, syn: 'Get-Help [<command>]', desc: 'Shows help.', ex: ['help Unlock-ADAccount'],
    run: (ctx, a) => {
      if (!a.Name) return [{ __fmt: true, lines: HELP_INDEX }];
      const c = CMDS[ALIAS[lc(a.Name)] || lc(a.Name)];
      if (!c) throw new PSError(`Get-Help could not find ${a.Name} in a help file in this session.`, 'ResourceUnavailable', 'Type help to see every command.');
      return [{ __fmt: true, lines: ['', 'NAME', '    ' + c.name, '', 'SYNOPSIS', '    ' + c.desc, '', 'SYNTAX', ...c.syn.split('\n').map(s => '    ' + s), '', 'EXAMPLES', ...c.ex.map(s => '    PS C:\\> ' + s), ''] }];
    } });
  const HELP_INDEX = ['', 'Commands on this server (type help <command> for more):', '',
    '  Look things up    Get-ADUser  Get-ADGroup  Get-ADComputer  Get-ADGroupMember',
    '                    Get-ADPrincipalGroupMembership  Get-ADOrganizationalUnit  Search-ADAccount',
    '  Fix accounts      Unlock-ADAccount  Enable-ADAccount  Disable-ADAccount  Set-ADAccountPassword',
    '                    Set-ADUser  Set-ADComputer  Move-ADObject',
    '  Make & delete     New-ADUser  New-ADGroup  Remove-ADUser  Remove-ADComputer  Remove-ADGroup',
    '  Groups            Add-ADGroupMember  Remove-ADGroupMember',
    '                    Add-ADPrincipalGroupMembership  Remove-ADPrincipalGroupMembership',
    '  Pipeline tools    Where-Object  ForEach-Object  Select-Object  Sort-Object  Measure-Object',
    '                    Format-Table  Format-List',
    '  Other             ConvertTo-SecureString  Read-Host  Get-Date  whoami  hostname  ls  cat  cls', '',
    '  Tips: Tab completes commands and names. Up/Down arrows bring back old commands.', '        Ctrl+C cancels a question. cat notes.txt has Kiwi\'s cheat sheet.', ''];

  // ---------------- session ----------------
  class Session {
    constructor(host) { this.host = host; this.vars = {}; this.frames = []; this.tips = []; }
    get w() { return this.host.world(); }
    out(text, cls) { this.host.print(text, cls || 'out'); }
    tip(msg) { if (!this.tips.includes(msg)) this.tips.push(msg); }
    missing(obj, p) { if (obj && obj.__ad && /^(lockedout|title|department|description|memberof|passwordlastset|office|company|manager|emailaddress|lastlogondate|members|operatingsystem|enabled)$/i.test(p)) this.tip(`${p} isn't loaded by default. Add -Properties ${p} to the Get- command.`); }
    prop(it, name) { const v = getProp(it, name); if (v === undefined) { this.missing(it, name); return null; } return v; }
    getVar(name) {
      const n = lc(name);
      if (n === 'true') return true; if (n === 'false') return false; if (n === 'null') return null;
      if (n === '_' || n === 'psitem') { const f = this.frames[this.frames.length - 1]; return f ? f._ : null; }
      if (n === 'env:username') return 'Administrator'; if (n === 'env:computername') return 'DC01'; if (n === 'env:userdomain') return 'MOCHI';
      return this.vars[n];
    }
    varPath(name, path) {
      let v = this.getVar(name);
      for (const p of path) { const nv = getProp(v, p); if (nv === undefined) { this.missing(v, p); v = null; } else v = nv; }
      return v;
    }
    interp(s) {
      return s.replace(/\$\(([^()]*)\)|\$\{([^}]+)\}|\$([A-Za-z_][\w:]*)((?:\.[A-Za-z_]\w*)*)/g, (m, sub, br, name, path) => {
        if (sub !== undefined) return str(this.evalAst(parseExpr(tokenize(sub))));
        if (br !== undefined) return str(this.getVar(br));
        return str(this.getVar(name)) + (path || '');
      });
    }
    evalAst(ast, item, mode) {
      const go = n => this.evalAst(n, item, mode);
      if (item !== undefined) this.frames.push({ _: item });
      try {
        switch (ast.k) {
          case 'lit': return ast.interp ? this.interp(ast.v) : ast.v;
          case 'var': return this.varPath(ast.name, ast.path);
          case 'word': return mode && ast.side === 'left' ? mode(ast.v) : ast.v;
          case 'group': return go(ast.e);
          case 'not': return !truthy(go(ast.e));
          case 'bin': { const l = truthy(go(ast.l)); if (ast.op === 'and') return l && truthy(go(ast.r)); if (ast.op === 'or') return l || truthy(go(ast.r)); return l !== truthy(go(ast.r)); }
          case 'cmp': return compare(go(ast.l), go(ast.r), ast.op);
        }
      } finally { if (item !== undefined) this.frames.pop(); }
      return null;
    }
    filterPred(filter, type) {
      const text = filter && filter.__block !== undefined ? filter.__block : str(filter);
      if (text.trim() === '*') return () => true;
      let ast;
      try { ast = parseExpr(tokenize(text)); } catch (e) { throw new PSError(`Error parsing query: '${text}' Error Message: 'syntax error' at position: '1'.`, 'ParserError', `Filters look like: -Filter "Name -like '*bun*'"  or  -Filter 'Enabled -eq $false'`); }
      const w = this.w;
      return o => {
        if (type === 'ou') return truthy(this.evalAst(ast, undefined, p => { const k = { name: 'name', distinguishedname: 'dn', description: 'desc' }[lc(p)]; if (!k) throw new PSError('One or more properties are invalid.', 'InvalidArgument'); return o[k]; }));
        const full = fullProps(w, o);
        return truthy(this.evalAst(ast, undefined, p => {
          const k = canonProp(full, p);
          if (!k) throw new PSError('One or more properties are invalid.', 'InvalidArgument', `'${p}' isn't a ${type} property. Common ones: Name, SamAccountName, Department, Title, Enabled.`);
          return full[k];
        }));
      };
    }
    async ask(label, mask) {
      const v = await this.host.prompt(label, { mask });
      if (v === null) throw new PSError('The operation was stopped (Ctrl+C).', 'OperationStopped');
      return v;
    }
    async askParam(cmd, name) {
      this.out(`cmdlet ${cmd} at command pipeline position 1`, 'out');
      this.out('Supply values for the following parameters:', 'out');
      return await this.ask(name, false);
    }
    async confirm(a, op, target) {
      if (a.WhatIf) { this.out(`What if: Performing the operation "${op}" on target "${target}".`, 'out'); return false; }
      if (a.Confirm === false || this.yesAll) return true;
      if (this.noAll) return false;
      this.out('', 'out'); this.out('Confirm', 'out'); this.out('Are you sure you want to perform this action?', 'out');
      this.out(`Performing the operation "${op}" on target "${target}".`, 'out');
      const ans = lc((await this.ask('[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y")', false)).trim());
      if (ans === 'a') { this.yesAll = true; return true; }
      if (ans === 'l') { this.noAll = true; return false; }
      return ans === '' || ans === 'y' || ans === 'yes';
    }
    async evalArg(group) {
      const vals = [];
      for (const t of group) vals.push(await this.evalTok(t));
      return group.length > 1 ? vals : vals[0];
    }
    async evalTok(t) {
      switch (t.t) {
        case 'str': return t.interp ? this.interp(t.v) : t.v;
        case 'num': return t.v;
        case 'word': return t.v;
        case 'var': return this.varPath(t.name, t.path);
        case 'block': return { __block: t.text };
        case 'hash': { const o = {}; for (const st of splitOn(tokenize(t.text, true), 'semi')) { if (!st.length) continue; if (st[1] && st[1].t === 'assign') o[st[0].v] = await this.evalArg(st.slice(2).filter(x => x.t !== 'comma')); } return o; }
        case 'sub': {
          const res = [];
          for (const s of parseStatements(tokenize(t.text))) { if (s.kind === 'assign') { this.vars[lc(s.name)] = unwrap(await this.runPipeline(s.pipe)); } else res.push(...await this.runPipeline(s.pipe)); }
          return t.arr ? res : unwrap(res);
        }
      }
      throw new PSError(`Unexpected token '${tokText(t)}' in expression or statement.`, 'ParserError');
    }
    bind(spec, toks) {
      const names = Object.keys(spec.params);
      const match = raw => {
        const r = lc(raw);
        const exact = names.find(n => lc(n) === r); if (exact) return exact;
        const pre = names.filter(n => lc(n).startsWith(r));
        if (pre.length === 1) return pre[0];
        if (pre.length > 1) throw new PSError(`Parameter cannot be processed because the parameter name '${raw}' is ambiguous. Possible matches include: ${pre.map(p => '-' + p).join(' ')}.`, 'InvalidArgument');
        throw new PSError(`A parameter cannot be found that matches parameter name '${raw}'.`, 'InvalidArgument', `Type help ${spec.name} to see its parameters.`);
      };
      const named = {}, pos = [];
      const readGroup = i => { const g = []; if (i >= toks.length || toks[i].t === 'param' || toks[i].t === 'comma') return [null, i]; g.push(toks[i++]); while (toks[i] && toks[i].t === 'comma' && toks[i + 1]) { g.push(toks[i + 1]); i += 2; } return [g, i]; };
      let i = 0;
      while (i < toks.length) {
        const t = toks[i];
        if (t.t === 'param') {
          const p = match(t.name), d = spec.params[p];
          if (t.colon) { const [g, ni] = readGroup(i + 1); named[p] = g || []; i = ni; continue; }
          if (d.type === 'switch') { named[p] = true; i++; continue; }
          const [g, ni] = readGroup(i + 1);
          if (!g) throw new PSError(`Missing an argument for parameter '${p}'. Specify a parameter of type '${typeName(d.type)}' and try again.`, 'InvalidArgument');
          named[p] = g; i = ni; continue;
        }
        if (t.t === 'comma') { i++; continue; }
        const [g, ni] = readGroup(i); pos.push(g); i = ni;
      }
      const posParams = names.filter(n => spec.params[n].pos !== undefined).sort((x, y) => spec.params[x].pos - spec.params[y].pos);
      for (const g of pos) {
        const p = posParams.find(n => named[n] === undefined);
        if (!p) throw new PSError(`A positional parameter cannot be found that accepts argument '${g.map(tokText).join(',')}'.`, 'InvalidArgument', `Type help ${spec.name} to see how it's used.`);
        named[p] = g;
      }
      return named;
    }
    async coerce(spec, named) {
      const a = {};
      for (const p of Object.keys(named)) {
        const d = spec.params[p], g = named[p];
        if (g === true) { a[p] = true; continue; }
        let v = await this.evalArg(g);
        switch (d.type) {
          case 'switch': a[p] = truthy(v); break;
          case 'bool':
            if (typeof v === 'boolean') a[p] = v;
            else if (typeof v === 'number') a[p] = v !== 0;
            else throw new PSError(`Cannot process argument transformation on parameter '${p}'. Cannot convert value "System.String" to type "System.Boolean". Boolean parameters accept only Boolean values and numbers, such as $True, $False, 1 or 0.`, 'InvalidArgument', `Use $true or $false (with the $ sign).`);
            break;
          case 'list': a[p] = list(v); break;
          case 'int': a[p] = Number(v); if (isNaN(a[p])) throw new PSError(`Cannot convert value "${str(v)}" to type "System.Int32".`, 'InvalidArgument'); break;
          case 'string': a[p] = v == null ? null : Array.isArray(v) ? v.map(str).join(',') : isObj(v) ? (v.DistinguishedName || v.Name || str(v)) : str(v); break;
          case 'filter': a[p] = v; break;
          case 'hash': if (!isObj(v)) throw new PSError(`Cannot bind parameter '${p}'. It needs a hashtable like @{title='Baker'}.`, 'InvalidArgument'); a[p] = v; break;
          default: a[p] = v;
        }
      }
      return a;
    }
    async runCmd(cmd, input) {
      const key = ALIAS[lc(cmd.name)] || lc(cmd.name);
      const spec = CMDS[key];
      if (!spec) {
        let hint = 'Type help to see what this server knows.';
        const near = Object.values(CMDS).map(c => c.name).find(n => lev(lc(n), lc(cmd.name)) <= 2);
        if (near) hint = `Did you mean ${near}?`;
        throw new PSError(`The term '${cmd.name}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`, 'ObjectNotFound', hint);
      }
      if (cmd.args.some(t => t.t === 'param' && t.name === '?')) return await CMDS['get-help'].run(this, { Name: spec.name }, []);
      if (spec.raw) return await spec.run(this, cmd.args, input || []);
      const named = this.bind(spec, cmd.args);
      if (input && input.length && spec.pipe && named[spec.pipe] === undefined && !spec.all) {
        const base = await this.coerce(spec, named);
        const out = [];
        for (const item of input) {
          const a = Object.assign({}, base, { [spec.pipe]: item });
          try { out.push(...await spec.run(this, a, [])); } catch (e) { if (e.cat === 'OperationStopped') throw e; this.printError(e, spec.name); }
        }
        return out;
      }
      try {
        const a = await this.coerce(spec, named);
        return await spec.run(this, a, input || []);
      } catch (e) { if (e instanceof PSError && !e.cmd) e.cmd = spec.name; throw e; } // errors name the command that failed, not the last one in the pipeline
    }
    async runPipeline(pipe) {
      let items = null;
      for (const stage of pipe) {
        if (stage.kind === 'expr') {
          const groups = splitOn(stage.toks, 'comma');
          if (groups.length > 1) { items = []; for (const g of groups) items.push(...list(await this.evalExprToks(g))); }
          else { const v = await this.evalExprToks(stage.toks); items = Array.isArray(v) ? v : v === undefined ? [] : [v]; }
        } else items = await this.runCmd(stage, items);
      }
      return items || [];
    }
    async evalExprToks(toks) {
      if (toks.length === 1) return await this.evalTok(toks[0]);
      const pre = [];
      for (const t of toks) pre.push(t.t === 'sub' ? { t: 'num', v: 0, val: await this.evalTok(t) } : t);
      const ast = parseExpr(pre.map(t => t.val !== undefined ? { t: 'var', name: '__tmp' + pre.indexOf(t), path: [] } : t));
      pre.forEach((t, i) => { if (t.val !== undefined) this.vars['__tmp' + i] = t.val; });
      return this.evalAst(ast);
    }
    async runBlock(text, item) {
      this.frames.push({ _: item });
      try {
        const out = [];
        for (const s of parseStatements(tokenize(text))) {
          if (s.kind === 'assign') this.vars[lc(s.name)] = unwrap(await this.runPipeline(s.pipe));
          else out.push(...await this.runPipeline(s.pipe));
        }
        return out;
      } finally { this.frames.pop(); }
    }
    printError(e, cmdName) {
      if (!(e instanceof PSError)) { console.error(e); e = new PSError(String(e && e.message || e), 'NotSpecified'); }
      this.out((cmdName ? cmdName + ' : ' : '') + e.message, 'err');
      this.out(`    + CategoryInfo          : ${e.cat}`, 'err dim');
      if (e.hint) this.out('\u2661 hint: ' + e.hint, 'hint');
    }
    async run(line) {
      this.tips = []; this.yesAll = false; this.noAll = false;
      let sts;
      try { sts = parseStatements(tokenize(line)); }
      catch (e) { this.printError(e, ''); return; }
      for (const s of sts) {
        let cmdName = '';
        try {
          cmdName = s.pipe[s.pipe.length - 1].kind === 'cmd' ? (CMDS[ALIAS[lc(s.pipe[s.pipe.length - 1].name)] || lc(s.pipe[s.pipe.length - 1].name)] || {}).name || s.pipe[s.pipe.length - 1].name : '';
          const res = await this.runPipeline(s.pipe);
          if (s.kind === 'assign') this.vars[lc(s.name)] = unwrap(res);
          else for (const l of formatValues(res)) this.out(l, 'out');
        } catch (e) {
          const first = s.pipe.find(x => x.kind === 'cmd');
          this.printError(e, e.cat === 'ParserError' ? '' : (e.cmd || cmdName || (first && first.name) || ''));
        } finally {
          this.host.changed && this.host.changed();
        }
      }
      for (const t of this.tips) this.out('\u2661 tip: ' + t, 'hint');
    }
    complete(line, words) {
      // Tab completion: returns list of candidate full lines.
      const m = line.match(/^(.*?)([^\s|;(,]*)$/);
      const head = m[1], word = m[2];
      const seg = head.split(/[|;(]/).pop();
      const segWords = seg.trim() ? seg.trim().split(/\s+/) : [];
      let cands = [];
      if (word.startsWith('-') && segWords.length) {
        const spec = CMDS[ALIAS[lc(segWords[0])] || lc(segWords[0])];
        if (spec && spec.params) cands = Object.keys(spec.params).filter(p => !COMMON[p] || p === 'Confirm').map(p => '-' + p).filter(p => lc(p).startsWith(lc(word)));
      } else if (!segWords.length) {
        cands = Object.values(CMDS).map(c => c.name).filter(n => lc(n).startsWith(lc(word))).sort();
      } else {
        const w = this.w;
        const q = lc(word.replace(/^['"]/, ''));
        const pool = [...w.objects.map(o => o.type === 'computer' ? o.name : o.sam), ...Object.keys(FILES)];
        cands = pool.filter(n => lc(n).startsWith(q)).sort().map(n => /\s/.test(n) ? `'${n}'` : n);
      }
      return cands.map(c => head + c);
    }
  }
  function typeName(t) { return { string: 'System.String', bool: 'System.Boolean', list: 'System.String[]', int: 'System.Int32', any: 'System.Object', filter: 'System.String', hash: 'System.Collections.Hashtable' }[t] || 'System.Object'; }
  function unwrap(res) { return res.length === 0 ? null : res.length === 1 ? res[0] : res; }

  window.PS = { Session, tokenize, parseExpr, SecureString, CMDS, fmtDate,
    lib: { def, P, PSError, hide, list, lc, str, isObj, wild, getProp, truthy, fmtDate, tableLines, listLines, FILES, HELP_INDEX, CMDS, ALIAS, need, cell } };
})();
