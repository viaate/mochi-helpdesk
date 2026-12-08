// ch16.js: Chapter 16 "Patch party" (job: IT Operations Manager). Patching with WSUS on DC01.
// t46 Patch Tuesday: approve this month's updates for the Pilot group only, with a deadline.
// t47 The update broke the printer: roll back the one bad update, block it in WSUS, roll the rest out to everyone.
// t48 Fix it today: an out-of-band fix for an exploited bug (CISA KEV) to every computer, deadline today,
//     and the PC that stopped reporting (its Windows Update service was Disabled).
// The world lives in js/wsus.js (window.WSUS). The Update Services console is js/apps/wsus.js; the Windows Update
// pages on coworker PCs are in js/apps/settings.js.
(function () {
  'use strict';
  const TK = window.TICKETS, WS = window.WSUS, SEC = window.SEC;
  if (!TK || !TK.addChapter || !WS) return;
  WS.hooks(TK); // plain-English ticket notes and labels for WSUS and Windows Update changes
  const KIT = WS.BAKERY, SPR = WS.SPROUT, ALL = WS.ALL;
  const PT = ['lcu', 'net', 'msrt', 'prn']; // this Patch Tuesday
  const OTHERS = ['Office', 'Front', 'Laptops'];
  const K = id => 'KB' + WS.KB[id];
  const U = (w, id) => WS.upd(w, id);
  const SHORT = { lcu: `the Cumulative Update (${K('lcu')})`, net: `.NET (${K('net')})`, msrt: `the Malicious Software Removal Tool (${K('msrt')})`, prn: `the printing update (${K('prn')})`,
    prev: `the Cumulative Update Preview (${K('prev')})`, drv: 'the Epson driver', oob: `the out-of-band update (${K('oob')})` };
  const nameList = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const since = (w, c) => w.log.filter(e => e.t >= ((c && c.start) || 0));
  const approvals = (w, id) => { const u = U(w, id); if (u.declined) return 'Declined'; const g = Object.keys(u.approvals); return g.length ? g.map(x => `${x}: ${WS.approvalText(u, x)}`).join('; ') : 'Not approved'; };
  const groupsGetting = (w, id) => OTHERS.concat(['Pilot']).filter(g => WS.effective(U(w, id), g) === 'install');

  const ART = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><g transform="rotate(-35 32 32)"><rect x="9" y="22" width="46" height="20" rx="10" fill="#f4c49a" stroke="#4a3352" stroke-width="2.5"/><rect x="23" y="22" width="18" height="20" fill="#fbe2c8" stroke="#4a3352" stroke-width="2"/><circle cx="14.5" cy="29" r="1.1" fill="#c98a5e"/><circle cx="18.5" cy="35" r="1.1" fill="#c98a5e"/><circle cx="14.5" cy="35" r="1.1" fill="#c98a5e"/><circle cx="49.5" cy="29" r="1.1" fill="#c98a5e"/><circle cx="45.5" cy="35" r="1.1" fill="#c98a5e"/><circle cx="49.5" cy="35" r="1.1" fill="#c98a5e"/><circle cx="29" cy="30" r="1.7" fill="#4a3352"/><circle cx="35" cy="30" r="1.7" fill="#4a3352"/><path d="M29.5 35q2.5 2.4 5 0" stroke="#4a3352" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="26.5" cy="33.5" r="1.4" fill="#ff9fb8" opacity=".8"/><circle cx="37.5" cy="33.5" r="1.4" fill="#ff9fb8" opacity=".8"/></g><path d="M49 9l1.6 3.6 3.6 1.6-3.6 1.6L49 19.4l-1.6-3.6-3.6-1.6 3.6-1.6z" fill="#ffd77a" stroke="#4a3352" stroke-width="1.2" stroke-linejoin="round"/><path d="M13 47l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z" fill="#86dcb8" stroke="#4a3352" stroke-width="1" stroke-linejoin="round"/></svg>';

  // ---------------- Check my work ----------------
  function quick46(w) {
    WS.look(w, 'computers', 'check');
    const out = ['Update Services on DC01: this Patch Tuesday\'s updates'];
    for (const id of PT.concat(['prev', 'drv'])) out.push(`   ${(U(w, id).kb ? K(id) : 'Driver').padEnd(10)} ${approvals(w, id)}`);
    out.push('', 'Computers > Pilot:');
    for (const c of WS.membersOf(w, 'Pilot')) { const s = WS.compSummary(w, c); out.push(`   ${c.name.padEnd(14)} ${String(s.pct).padStart(3)}% installed/not applicable   last report ${WS.agoText(c.last)}`); }
    return out;
  }
  function quick47(w) {
    WS.look(w, 'updates', 'check');
    const c = WS.client(w, KIT), pc = w.pcs[KIT], pr = SEC.printerBy(SEC.pcExtras(pc), 'pr1');
    SEC.pcRead(w, KIT, 'printq', 'check');
    const out = [`${K('prn')} on ${KIT}: ${c.installed.prn ? 'INSTALLED' : 'not installed'}`, `${K('prn')} in WSUS: ${approvals(w, 'prn')}`, '', 'The rest of the month in WSUS:'];
    for (const id of ['lcu', 'net', 'msrt']) out.push(`   ${K(id).padEnd(10)} ${approvals(w, id)}`);
    out.push('', `Kitchen Order Printer queue: ${pr.queue.length ? pr.queue.map(j => `${j.doc} (${j.status || 'waiting'})`).join(', ') : 'empty'}`);
    const done = (pc.printed || []).filter(p => WS.ORDERS.some(o => o[1] === p.doc)).map(p => p.doc);
    if (done.length) out.push(`Printed: ${done.join(', ')}`);
    return out;
  }
  function quick48(w) {
    WS.look(w, 'updates', 'check');
    const u = U(w, 'oob'), s = WS.summary(w, u);
    const out = [`${K('oob')} (out-of-band): ${approvals(w, 'oob')}`, `   Installed: ${s.installed} of ${s.total} computers (${s.pct}%)`];
    for (const c of WS.clients(w)) if (!c.installed.oob) out.push(`   ${c.name.padEnd(14)} ${!WS.reporting(w, c.name) ? 'NOT REPORTING to WSUS' : c.pending.oob ? 'waiting for a restart' : 'needs it'}`);
    out.push('', `${SPR} Windows Update service: ${(SEC.svcBy(SEC.pcExtras(w.pcs[SPR]), 'wuauserv') || {}).start}`);
    return out;
  }

  // Which orders were cancelled instead of printed?
  const printed = (w, doc) => (w.pcs[KIT].printed || []).some(p => p.doc === doc);
  const cancelled = (w, c) => WS.ORDERS.filter(o => since(w, c).some(e => e.id === `pc:${KIT}:printjob:${o[0]}` && e.op === 'cancel')).map(o => o[1]);
  // Updates other than the bad one that were taken off a PC, or approved for removal.
  function extraRemovals(w, c) {
    const bad = U(w, 'prn').key, out = new Set();
    for (const e of since(w, c)) { const m = String(e.id).match(/^pc:[^:]+:kb:(.+)$/); if (m && e.op === 'delete' && m[1] !== bad) { const u = WS.updates(w).find(x => x.key === m[1]); out.add(u && u.kb ? 'KB' + u.kb : m[1]); } }
    for (const u of WS.updates(w)) if (u.id !== 'prn' && Object.values(u.approvals).some(a => a.action === 'remove')) out.add(u.kb ? 'KB' + u.kb : u.title);
    return [...out];
  }

  const t46 = {
    id: 't46', ch: 16, num: 1046, npc: 'kiwi', title: 'Patch Tuesday',
    from: 'Kiwi Byteworth (kbyteworth), IT Lead',
    body: 'Hoo! This month\'s Patch Tuesday updates are waiting in WSUS (Update Services on DC01). Approve them for the Pilot group only, with a deadline. Not the preview, not the driver. Then check that the Pilot PCs got them.',
    need: ['On DC01, open Update Services (WSUS) and look at Updates > All Updates.',
      `Approve this Patch Tuesday's 4 updates for the Pilot group only: ${nameList(PT.map(id => SHORT[id]))}.`,
      'Give the Pilot approvals a deadline (One week is good).',
      'Leave the Cumulative Update Preview and the Epson driver Not approved. Don\'t decline any of the 4.',
      'Check Computers > Pilot: the 3 Pilot PCs should show the updates installed.'],
    intro: ['Hoo! Patch Tuesday\'s updates are here, {name}!', 'On the second Tuesday of every month, Microsoft releases its security fixes for Windows. DC01 runs WSUS, Windows Server Update Services: it downloads them, and WE decide which computers get what.',
      'But we never send fresh updates to everyone at once. First they go to the Pilot group: my laptop, your PC and the kitchen PC. One of each kind of computer we have.',
      'If nothing breaks, everyone else gets them in a few days. Approve this month\'s 4 updates for Pilot, with a deadline. Skip the preview and the driver. Hoo!'],
    waiting: ['Pilot only, with a deadline! The preview and the driver stay Not approved.'],
    thanks: ['Hoo hoo! Pilot is patched. Now we wait and see if anything breaks.', 'That\'s the whole trick of patching: test on a few, then roll out to all. Slow is smooth, and smooth is fast.'],
    lesson: {
      title: 'Patch Tuesday: test on a pilot group first',
      why: ['Microsoft releases security updates on the second Tuesday of every month: Patch Tuesday. Attackers read the same patch notes, so updates shouldn\'t wait long. But an update can also break something.',
        'So updates go out in rings. The Pilot group gets them first: a few computers, one of each kind. If nothing breaks after a few days, everyone else gets them.',
        'A deadline makes sure it really happens. Until the deadline, people can put off the restart. After it, Windows installs and restarts by itself.',
        'Not everything should be approved. A preview is an optional early test of next month\'s fixes. A driver only matters if a device needs it. Leave both Not approved. Defender\'s definition updates are approved automatically by a rule, because they come out several times a day.'],
      words: [['Patch Tuesday', 'The second Tuesday of each month, when Microsoft releases security updates.'], ['WSUS', 'Windows Server Update Services: a server role that downloads Microsoft updates and lets IT approve them for groups of computers.'],
        ['Pilot group (ring)', 'A few test computers that get updates first, so a bad update only hits a few PCs.'], ['Deadline', 'The date when an approved update installs (and restarts the PC) no matter what.'], ['Preview update', 'An optional early release of next month\'s non-security fixes, for testing.']],
      guiLabel: 'Update Services (WSUS)', guiApp: 'wsus',
      gui: ['Open Update Services on DC01. In the tree, click Updates > All Updates.',
        `Tick the 4 Patch Tuesday updates: ${nameList(PT.map(id => K(id)))}.`,
        'Click Approve... in the Actions pane. Set Pilot to Approved for Install and Deadline to One week. Leave All Computers and the other groups Not approved. Click OK.',
        'Leave the Cumulative Update Preview and the Epson driver alone.',
        'Click Computers > Pilot, then Refresh. The 3 Pilot PCs check in and show 100%.'],
      ps: [],
      check: ['Press Check my work, or open Computers > Pilot in Update Services: each Pilot PC should be at 100%.'],
      note: 'Approve-WsusUpdate can approve updates from PowerShell, but it can\'t set a deadline. Deadlines are set in the console\'s Approve dialog. (The KB numbers of Mochi Co.\'s updates are made up for the game.)',
    },
    findings: [
      { q: 'Why approve for the Pilot group first?', opts: ['If an update breaks something, only a few test PCs are hit', 'Pilot PCs download faster', 'WSUS only lets you pick one group'], a: 0, why: 'A pilot ring catches bad updates before they reach everyone.' },
      { q: 'When is Patch Tuesday?', opts: ['The second Tuesday of every month', 'Every Tuesday', 'The first Monday of every month'], a: 0, why: 'Microsoft releases its monthly security updates on the second Tuesday, around 10 AM Pacific time.' },
    ],
    setup(w) { WS.SC.patchDay(w); },
    after(w) { WS.SC.patchDay(w); WS.SC.pilotOn(w); },
    checks: [
      { label: 'This Patch Tuesday\'s 4 updates are approved for Pilot', test: w => PT.every(id => WS.effective(U(w, id), 'Pilot') === 'install'),
        fail: w => `Not approved for Pilot yet: ${nameList(PT.filter(id => WS.effective(U(w, id), 'Pilot') !== 'install').map(id => SHORT[id]))}.` },
      { label: 'Nobody else gets them yet', test: w => PT.concat(['prev', 'drv']).every(id => OTHERS.every(g => !WS.effective(U(w, id), g))),
        fail: w => { const bad = PT.concat(['prev', 'drv']).filter(id => OTHERS.some(g => WS.effective(U(w, id), g))); const g = bad.length && U(w, bad[0]).approvals[ALL] ? 'All Computers' : 'other groups'; return `You approved ${nameList(bad.map(id => SHORT[id]))} for ${g}. Pilot first! If an update is bad, it hits 3 PCs instead of 16.`; } },
      { label: 'Pilot\'s approvals have a deadline', test: w => PT.every(id => WS.effective(U(w, id), 'Pilot') !== 'install' || WS.deadlineFor(U(w, id), 'Pilot') != null),
        fail: 'Give the Pilot approvals a deadline (One week is good), so PCs can\'t put the restart off forever. Approve-WsusUpdate can\'t set one: use the Approve dialog in Update Services.' },
      { label: 'The preview stays Not approved', test: w => !Object.keys(U(w, 'prev').approvals).length,
        fail: 'The Cumulative Update Preview is an optional test release of next month\'s fixes. Leave it Not approved: testers try previews, not the bakery.' },
      { label: 'The driver stays Not approved', test: w => !Object.keys(U(w, 'drv').approvals).length,
        fail: 'Don\'t push drivers through WSUS unless a device needs a fix. The receipt printer works fine with its current driver.' },
      { label: 'None of this month\'s updates was declined', test: w => PT.every(id => !U(w, id).declined),
        fail: w => `You declined ${nameList(PT.filter(id => U(w, id).declined).map(id => SHORT[id]))}. Declined updates never reach any PC, so those security fixes are gone. Approve it again to un-decline it.` },
    ],
    targets: ['wsus:approve:*', `wsus:decline:kb${WS.KB.prev}`, 'wsus:decline:drv-epson-tm'],
    verify: ['wsus:computers'],
    quickFn: quick46,
    chips: ['Pilot', K('lcu'), K('prn')],
  };

  const t47 = {
    id: 't47', ch: 16, num: 1047, npc: 'biscuit', title: 'The update broke the printer',
    from: 'Biscuit Honeypaw (bhoneypaw), Bakery',
    body: 'Since this morning the kitchen order printer won\'t print! Every order says "Error - Printing". Kiwi says the kitchen PC got new updates yesterday because it\'s in the Pilot group. Three orders are waiting!',
    need: [`Find the update that broke it: on ${KIT}, Settings > Windows Update > Update history (or Get-HotFix -ComputerName ${KIT}).`,
      `Take ONLY that update off the kitchen PC: Settings > Windows Update > Update history > Uninstall updates, or set it to Approved for Removal for Pilot in WSUS.`,
      `Make sure WSUS won't send it again: Not approved, Approved for Removal, or Declined.`,
      `The other updates passed the pilot: approve ${nameList(['lcu', 'net', 'msrt'].map(id => SHORT[id]))} for everyone (Office, Front and Laptops, or All Computers).`,
      'Don\'t uninstall every update, pause updates or decline the security updates.',
      'Check the kitchen print queue: the 3 orders should print.'],
    intro: ['Oh, {name}, thank goodness! The kitchen printer is broken!', 'Every order since this morning just sits there saying "Error - Printing". I turned it off and on again. Twice!',
      'Kiwi says the kitchen PC is in the "Pilot" group and got new updates yesterday. Is that a coincidence?', 'Three orders are waiting, and Pip is getting hangry. Please help!'],
    waiting: ['Three orders are stuck! The kitchen PC is on my counter. Kiwi says WSUS on DC01 can help too.'],
    thanks: ['It\'s printing! Table 6, Pip\'s pickup and Saffron\'s delivery. Phew!', 'So the Pilot group is a taste tester: one kitchen PC got a tummy ache instead of the whole bakery.'],
    lesson: {
      title: 'One bad update: remove it, block it, keep patching',
      why: ['Pilot did its job! One pilot PC got a bad update, and the other 13 computers never saw it. That\'s why updates go to a few PCs first.',
        'Remove only the update that broke things. Uninstalling everything or pausing updates also throws away this month\'s security fixes, and attackers read the patch notes too.',
        'Then make sure WSUS won\'t send it again: Not approved, Approved for Removal (WSUS takes it off at the next check-in), or Declined. Declining stops WSUS offering it, but it does NOT uninstall it from PCs that already have it.',
        'The other updates passed the pilot, so they go to everyone now. In real life you\'d also report the problem to Microsoft and watch for a fixed version.'],
      words: [['Roll back', 'Take an update off again because it broke something.'], ['Approved for Removal', 'A WSUS approval that uninstalls the update from a group\'s PCs at their next check-in. Only updates marked Removable allow it.'],
        ['Decline', 'WSUS stops offering the update and hides it. PCs that already have it keep it.'], ['Known Issue Rollback', 'Microsoft\'s own switch that can turn off a buggy change in a non-security update without uninstalling it.']],
      guiLabel: 'Settings on the kitchen PC, and Update Services', guiApp: 'wsus',
      gui: [`Walk to the kitchen and use ${KIT}. Open Settings > Windows Update > Update history: ${K('prn')} went on right before the printer broke.`,
        `Click Uninstall updates, find ${K('prn')}, and click Uninstall. The PC restarts, and the stuck orders print.`,
        `On DC01, open Update Services > Updates > All Updates. Select ${K('prn')}, click Approve..., and set Pilot to Not approved (or Approved for Removal). OK.`,
        `Tick ${nameList(['lcu', 'net', 'msrt'].map(id => K(id)))}. Approve... > All Computers: Approved for Install > OK.`,
        `On ${KIT}: Settings > Bluetooth & devices > Printers & scanners > Kitchen Order Printer > Open print queue. It should be empty.`],
      ps: [`Get-HotFix -ComputerName ${KIT}`,
        `Get-WsusUpdate -Approval Approved | Where-Object { $_.Update.Title -like '*${K('prn')}*' } | Approve-WsusUpdate -Action Uninstall -TargetGroupName 'Pilot'`,
        `Get-WsusUpdate -Approval Approved -Status FailedOrNeeded | Where-Object { $_.Update.Title -notlike '*${K('prn')}*' } | Approve-WsusUpdate -Action Install -TargetGroupName 'All Computers'`,
        "Get-WsusComputer -ComputerTargetGroups 'Pilot'",
        `Get-PrintJob -ComputerName ${KIT} -PrinterName 'Kitchen Order Printer'`],
      check: [`Get-HotFix -ComputerName ${KIT}`, `Get-PrintJob -ComputerName ${KIT} -PrinterName 'Kitchen Order Printer'`],
      note: `-Action Uninstall means "Approved for Removal": WSUS takes the update off each Pilot PC at its next check-in. Get-WsusComputer makes them check in (in real life it can take up to a day). Never cancel the stuck orders: they print once ${K('prn')} is gone.`,
    },
    findings: [
      { q: 'Which update broke the printer?', opts: [`${K('prn')}, the printing update`, `${K('lcu')}, the Cumulative Update`, `${K('msrt')}, the Malicious Software Removal Tool`], a: 0, why: 'Update history shows it went on right before the orders got stuck, and its description talks about receipt printers.' },
      { q: 'Why did only the kitchen printer break?', opts: ['Only the Pilot group had the update so far', 'The other printers are wireless', 'WSUS fixed the others automatically'], a: 0, why: 'The update was approved for Pilot only. That\'s the point of a pilot.' },
      { q: 'What does Decline do to PCs that already have an update?', opts: ['Nothing: they keep it. Decline only stops WSUS offering it', 'It uninstalls it everywhere', 'It restarts them'], a: 0, why: 'To take an update off, uninstall it or use Approved for Removal.' },
    ],
    setup(w) { WS.SC.printerJam(w); },
    after(w) { WS.SC.printerJam(w); WS.SC.printerFixed(w); },
    checks: [
      { label: `${K('prn')} is off the kitchen PC`, test: w => { const c = WS.client(w, KIT); return !c.installed.prn && !c.pending.prn; },
        fail: w => Object.values(U(w, 'prn').approvals).some(a => a.action === 'remove') ? `It's Approved for Removal, but ${KIT} hasn't checked in yet. Refresh Update Services (or press Check for updates on the kitchen PC).` : `${K('prn')} is still installed on ${KIT}. Uninstall it there (Settings > Windows Update > Update history > Uninstall updates), or approve it for removal for Pilot in WSUS.` },
      { label: 'WSUS won\'t send it again', test: w => !groupsGetting(w, 'prn').length,
        fail: w => `${K('prn')} is still Approved for Install for ${nameList(groupsGetting(w, 'prn'))}. WSUS puts it right back at the next check-in. Set it to Not approved or Approved for Removal (or Decline it).` },
      { label: 'The 3 kitchen orders printed', test: w => WS.ORDERS.every(o => printed(w, o[1])),
        fail: (w, c) => { const x = cancelled(w, c); return x.length ? `You cancelled ${nameList(x)}! Those are customers' food. The orders print by themselves once the bad update is gone.` : 'The orders are still stuck. They print once the bad update is off the kitchen PC (the restart starts the Print Spooler fresh).'; } },
      { label: 'Everyone else gets the good updates', test: w => ['lcu', 'net', 'msrt'].every(id => OTHERS.every(g => WS.effective(U(w, id), g) === 'install')),
        fail: w => { const m = ['lcu', 'net', 'msrt'].filter(id => !OTHERS.every(g => WS.effective(U(w, id), g) === 'install')); return `Not approved for everyone yet: ${nameList(m.map(id => SHORT[id]))}. They passed the pilot: approve them for All Computers (or Office, Front and Laptops).`; } },
      { label: 'Only the bad update was removed', test: (w, c) => !extraRemovals(w, c).length,
        fail: (w, c) => `You also removed ${nameList(extraRemovals(w, c))}. Only take off the update that broke something: the others are security fixes.` },
      { label: 'Windows Update still works on the kitchen PC', test: w => { const c = WS.client(w, KIT); return !(c.paused > Date.now()) && WS.reporting(w, KIT); },
        fail: `Updates are paused (or the Windows Update service is off) on ${KIT}. That blocks next month's security fixes too. Resume updates.` },
      { label: 'No security update was declined', test: w => !['lcu', 'net'].some(id => U(w, id).declined),
        fail: w => `You declined ${nameList(['lcu', 'net'].filter(id => U(w, id).declined).map(id => SHORT[id]))}. Then no PC ever gets that security fix. Approve it again to un-decline it.` },
      { label: 'The preview and the driver stay Not approved', test: w => ['prev', 'drv'].every(id => !Object.keys(U(w, id).approvals).length),
        fail: 'Leave the Cumulative Update Preview and the Epson driver Not approved.' },
    ],
    notes: [{ test: (w, c) => since(w, c).some(e => e.id === `pc:${KIT}:kb:${U(w, 'prn').key}` && e.op === 'delete') && !!WS.client(w, KIT).installed.prn,
      msg: `WSUS put ${K('prn')} back after you uninstalled it, because it was still approved for Pilot. Block it in WSUS too!` }],
    targets: ['wsus:approve:*', `wsus:decline:kb${WS.KB.prn}`, `wsus:decline:kb${WS.KB.prev}`, 'wsus:decline:drv-epson-tm', `pc:${KIT}:kb:kb${WS.KB.prn}`, `pc:${KIT}:svc:spooler`, `pc:${KIT}:wupause`],
    verify: [`pc:${KIT}:printq`],
    quickFn: quick47,
    chips: [K('prn'), KIT, 'Kitchen Order Printer', 'Pilot'],
  };

  const t48 = {
    id: 't48', ch: 16, num: 1048, npc: 'marsha', title: 'Fix it today',
    from: 'Marsha Mallow (mmallow), CEO',
    body: `The news says attackers are using a brand-new Windows bug RIGHT NOW, and the government put it on its "Known Exploited Vulnerabilities" list. Microsoft sent a special update this morning (${K('oob')}). I want every computer patched TODAY. Every single one. (Also, Sprout told me last week they "fixed" the updates that kept restarting their PC. Is that... related?)`,
    need: [`In Update Services, find the out-of-band update ${K('oob')}. It arrived in this morning's sync.`,
      'Approve it for All Computers with a deadline of Today. No waiting for the pilot this time: attackers already use this bug.',
      'Find the computer that stopped reporting to WSUS (Computers > All Computers: look at Last Status Report) and fix it.',
      `Check that 100% of computers have ${K('oob')} (Reports, or the update's status). Keep the bad printing update blocked.`],
    intro: ['Hello, dear. I need you to drop everything.', 'The news says attackers are using a brand-new Windows bug RIGHT NOW. The government put it on its "Known Exploited Vulnerabilities" list!',
      'Microsoft sent a special update this morning, not on Patch Tuesday. Kiwi calls it "out of band". I want every computer patched TODAY.', 'Every. Single. One. Even my laptop. I know I never restart it. I\'m very busy.'],
    waiting: ['Every computer, today, dear. Kiwi says WSUS can show you which ones are missing it.'],
    thanks: ['Every single computer? Splendid! And before lunch!', 'Kiwi says Sprout\'s PC hadn\'t had an update in over a week. We\'ll have a little chat about "fixing" things. Kindly.'],
    lesson: {
      title: 'Out-of-band and exploited: everyone, today',
      why: ['Most months, updates wait for Patch Tuesday and go through the pilot first. But when attackers are already using a bug, Microsoft can release an out-of-band (OOB) update on any day.',
        'CISA, the US Cybersecurity and Infrastructure Security Agency, keeps the Known Exploited Vulnerabilities (KEV) catalog: bugs attackers really use. Those get patched now, on every computer. Waiting is the bigger risk.',
        'A deadline makes it happen. Once it has passed, Windows installs the update and restarts, even on laptops that never restart (sorry, Marsha).',
        'A computer that doesn\'t report to WSUS gets nothing, so check Last Status Report. Sprout set the Windows Update service to Disabled to stop restarts, and that stopped every security fix too. Error 0x80070422 means exactly that.',
        'The right way to stop surprise restarts is Active hours (Settings > Windows Update > Advanced options). Windows won\'t restart during them.'],
      words: [['Out-of-band (OOB)', 'An update released outside Patch Tuesday, usually because a bug is being attacked.'], ['CISA KEV', 'The Known Exploited Vulnerabilities catalog: vulnerabilities that attackers are using in the real world. Patch these first.'],
        ['Compliance', 'How many computers have the update. The goal is 100%.'], ['0x80070422', 'The Windows Update error you get when the Windows Update service is disabled.'], ['Active hours', 'The hours you usually use your PC. Windows won\'t restart for updates during them.']],
      guiLabel: 'Update Services and Settings', guiApp: 'wsus',
      gui: [`In Update Services, click Updates > Security Updates and select the out-of-band update (${K('oob')}). Its details say Exploited: Yes.`,
        'Click Approve... Set All Computers to Approved for Install and Deadline to Today. OK.',
        `Click Computers > All Computers. ${SPR}'s Last Status Report is 9 days old!`,
        `Walk to Sprout's desk and use ${SPR}. Settings > Windows Update shows error 0x80070422. Open Settings > System > Troubleshoot > Other troubleshooters and Run Windows Update. Then go back to Windows Update and press Check for updates.`,
        'Kind extra: Windows Update > Advanced options > Active hours, so Sprout\'s PC won\'t restart during work.',
        `On DC01, open Reports in Update Services: ${K('oob')} should be on 16 of 16 computers.`],
      ps: [],
      check: ['Press Check my work, or open Reports in Update Services: the out-of-band update should be at 100%.'],
      note: `PowerShell can fix Sprout's PC from DC01 too: Set-Service -ComputerName ${SPR} -Name wuauserv -StartupType Manual -Status Running. But the deadline has to be set in the Approve dialog, because Approve-WsusUpdate has no -Deadline. (CVE-2026-49999 and the KB numbers are made up for the game. CISA's KEV catalog is real.)`,
    },
    findings: [
      { q: 'Why skip the pilot this time?', opts: ['Attackers are already using the bug (it\'s on CISA\'s KEV list), so waiting is the bigger risk', 'Pilot groups are only for drivers', 'Out-of-band updates can\'t break anything'], a: 0, why: 'For an exploited bug, the risk of waiting is bigger than the risk of the update.' },
      { q: `Why did ${SPR} stop getting updates?`, opts: ['Its Windows Update service was set to Disabled (error 0x80070422)', 'Its network cable was unplugged', 'WSUS deleted it'], a: 0, why: 'Sprout disabled wuauserv to stop restarts, so it stopped checking in to WSUS.' },
      { q: 'What\'s the right way to stop updates restarting Sprout\'s PC during work?', opts: ['Set Active hours', 'Disable the Windows Update service', 'Pause updates again every 5 weeks'], a: 0, why: 'Active hours keep restarts out of the workday, and the PC still gets its fixes.' },
    ],
    setup(w) { WS.SC.oobOn(w); },
    after(w) { WS.SC.oobOn(w); WS.SC.oobDone(w); },
    checks: [
      { label: `${K('oob')} is approved for every computer`, test: w => WS.GROUPS.every(g => WS.effective(U(w, 'oob'), g) === 'install'),
        fail: w => `Still not approved for: ${nameList(WS.GROUPS.filter(g => WS.effective(U(w, 'oob'), g) !== 'install'))}. No waiting for the pilot: approve it for All Computers.` },
      { label: 'With a deadline of today', test: w => WS.GROUPS.every(g => WS.isDue(U(w, 'oob'), g)),
        fail: 'Give it a deadline of Today. Without one, laptops that never restart (Marsha\'s and Jelly\'s!) keep it waiting for a restart.' },
      { label: `${SPR} reports to WSUS again`, test: w => WS.reporting(w, SPR),
        fail: `${SPR} still isn't reporting: its Windows Update service is Disabled. Run the Windows Update troubleshooter on it (Settings > System > Troubleshoot > Other troubleshooters), or Set-Service -ComputerName ${SPR} -Name wuauserv -StartupType Manual -Status Running.` },
      { label: `100% of computers have ${K('oob')}`, test: w => WS.clients(w).every(c => c.installed.oob),
        fail: w => {
          const m = WS.clients(w).filter(c => !c.installed.oob), why = {};
          for (const c of m) { const k = WS.effective(U(w, 'oob'), c.group) !== 'install' ? 'not approved for their group' : !WS.reporting(w, c.name) ? 'not reporting to WSUS' : c.pending.oob ? 'waiting for a restart' : 'not checked in yet (Refresh Update Services)'; (why[k] = why[k] || []).push(c.name); }
          const names = a => a.length > 5 ? a.slice(0, 4).join(', ') + ` and ${a.length - 4} more` : a.join(', ');
          return `Missing on ${m.length} computer${m.length === 1 ? '' : 's'}. ${Object.entries(why).map(([k, a]) => `${k[0].toUpperCase() + k.slice(1)}: ${names(a)}.`).join(' ')}`;
        } },
      { label: 'The bad printing update is still blocked', test: w => !groupsGetting(w, 'prn').length,
        fail: w => `${K('prn')} (the update that broke the kitchen printer) is approved for ${nameList(groupsGetting(w, 'prn'))} again!` },
    ],
    targets: ['wsus:approve:*', `pc:${SPR}:svc:wuauserv`, `pc:${SPR}:svc:bits`, `pc:${SPR}:activehours`, `pc:${SPR}:wupause`],
    verify: ['wsus:updates'],
    quickFn: quick48,
    chips: [K('oob'), SPR, 'wuauserv', 'All Computers'],
  };

  const GUIDE = { id: 'wsus', app: 'wsus', title: 'Update Services (WSUS)',
    open: 'the <b>Update Services</b> icon on DC01\'s desktop (from chapter 16), or Start > type <b>wsus</b>.',
    html: `<ul><li><b>Updates</b> lists what Microsoft released. Use the <b>Approval</b> and <b>Status</b> filters at the top. Tick updates, then <b>Approve...</b> in the Actions pane.</li>
      <li>In the Approve dialog, each computer group gets <b>Approved for Install</b>, <b>Approved for Removal</b> or <b>Not approved</b>, and installs can get a <b>Deadline</b>. A computer gets what its own group <i>and</i> All Computers approve.</li>
      <li>Patch Tuesday (the 2nd Tuesday): approve for <b>Pilot</b> first, then everyone. An exploited bug (on CISA's KEV list): <b>All Computers</b>, deadline <b>Today</b>.</li>
      <li><b>Decline</b> stops WSUS offering an update. It does not uninstall it. To take one off, use Approved for Removal, or Settings > Windows Update > Update history > <b>Uninstall updates</b> on the PC.</li>
      <li><b>Computers</b> shows each PC's <b>Last Status Report</b>. Days old? Its Windows Update service is probably off (error <b>0x80070422</b>).</li>
      <li><b>Reports</b> shows how many computers have each update. Aim for 100%.</li>
      <li>Leave previews and drivers Not approved unless you need them. (The KB numbers of Mochi Co.'s own updates are made up; KB890830 and KB2267602 are real.)</li>
      <li>Microsoft announced in 2024 that WSUS is deprecated: it still works and still gets fixes, but new features go to cloud tools like Windows Autopatch and Intune.</li></ul>`,
    ps: ['Get-WsusUpdate -Approval Unapproved -Status FailedOrNeeded', "Get-WsusUpdate | Where-Object { $_.Update.Title -like '*KB5091980*' } | Approve-WsusUpdate -Action NotApproved -TargetGroupName 'Pilot'",
      "Get-WsusComputer -ComputerTargetGroups 'Pilot'", 'Get-HotFix -ComputerName BAKERY-PC-01'] };

  TK.addChapter({ n: 16, name: 'Patch party', blurb: 'Patch Tuesday, one bad update and an emergency fix', sticker: 'bandaid', job: 'IT Operations Manager', art: ART }, [t46, t47, t48], {
    job: { emoji: 'bandaid', does: 'Keeps every computer running and patched: plans update rings and maintenance windows, handles changes and outages, and proves the fleet is compliant.', tools: 'WSUS (Update Services), Windows Update, PowerShell, compliance reports, a change calendar', certs: 'ITIL 4 Foundation, CompTIA Server+, Microsoft 365 Endpoint Administrator (MD-102)' },
    apps: ['wsus'],
    guides: [GUIDE],
  });
})();
