// side/aplus.js: CompTIA A+ side jobs. Desk-side fixes on coworker PCs with the Services console and the print queue.
(function () {
  'use strict';
  const TK = window.TICKETS, H = TK.H, SEC = window.SEC;
  const KITCHEN = H.KITCHEN, SPROUT = H.SPROUT;
  const pc = (w, n) => SEC.pcExtras(w.pcs[n]);
  const svc = (w, n, id) => SEC.svcBy(pc(w, n), id) || {};
  const queue = w => (SEC.printerBy(pc(w, KITCHEN), 'pr1') || { queue: [] }).queue;
  const printed = (w, doc) => (pc(w, KITCHEN).printed || []).some(p => p.doc === doc);
  const cancelled = (w, c, id) => w.log.some(e => e.t >= ((c && c.start) || 0) && e.id === `pc:${KITCHEN}:printjob:${id}` && e.op === 'cancel');
  const ORDERS = [['j2', 'Order #1182 (table 4)'], ['j3', 'Order #1183 (pickup: Hazel)'], ['j4', 'Order #1184 (delivery: Noodle)']];
  const autoStart = s => s.start === 'Automatic' || s.start === 'Automatic (Delayed Start)';
  const svcLines = (w, n, ids) => ids.map(id => { const s = svc(w, n, id); return s.name ? `   ${s.name.padEnd(36)} ${String(s.status).padEnd(8)} ${s.start}` : `   ${id.padEnd(36)} (not installed)`; });

  TK.addSide({
    id: 's5', side: true, cert: 'aplus', num: 2005, npc: 'biscuit', kind: 'pc', machine: KITCHEN, title: 'The order printer is stuck',
    from: 'Biscuit Honeypaw (bhoneypaw), Head Baker',
    body: 'The kitchen order printer stopped printing! Orders are piling up and Bun is reading them off the screen like a town crier. Also, every time the PC restarts, nothing prints at all until Kiwi comes and does "the thing".',
    need: ['Use BAKERY-PC-01, the PC on Biscuit\'s counter.', 'Open the Kitchen Order Printer\'s print queue (Settings > Bluetooth & devices > Printers & scanners) and find what\'s stuck.', 'Cancel the stuck job, but not the orders behind it.', 'Restart the Print Spooler service in the Services app, so the stuck job really goes away and the orders print.', 'Set the Print Spooler to start Automatically, so printing works after every restart.', 'Open the print queue again to check it\'s empty.'],
    thanks: ['The orders are printing! Bun can stop shouting now. *Bun keeps shouting anyway*', 'And it works after a restart too? No more calling Kiwi for "the thing"? You\'re a legend.'],
    lesson: {
      title: 'Print queues and the Print Spooler',
      why: ['Windows doesn\'t send a document straight to the printer. It hands it to the Print Spooler service, which lines jobs up in a queue and feeds them to the printer one at a time.',
        'If the job at the front gets stuck (here, a 400-page poster sent to a little receipt printer), every job behind it waits forever. Cancelling it often just says "Deleting" and sits there, because the spooler is still holding on to it.',
        'Restarting the Print Spooler service lets go of the stuck job, and the rest of the queue prints. And a service\'s Startup type decides whether Windows starts it by itself: Manual means "only when someone starts it", which is why printing died after every restart.'],
      words: [['Print Spooler', 'The Windows service that queues print jobs and sends them to printers (spoolsv.exe).'], ['Print queue', 'The line of documents waiting to print.'], ['Service', 'A program Windows runs in the background, with no window. Printing, updates and antivirus are all services.'], ['Startup type', 'Automatic (starts with Windows), Manual (only when asked), or Disabled (can\'t start at all).'], ['services.msc', 'The Services console: the classic place to start, stop and configure services.']],
      guiLabel: 'Settings and Services', guiApp: 'settings',
      gui: ['Open Settings > Bluetooth & devices > Printers & scanners. Click Kitchen Order Printer, then Open print queue.', 'The poster at the top says Error. Click it and press Cancel. It changes to Deleting... and stays there.', 'Open Services (Start, type services). Find Print Spooler. Right-click it and choose Restart.', 'Double-click Print Spooler. Set Startup type to Automatic and press OK.', 'Open the print queue again: the poster is gone and the three orders printed.'],
      ps: ["Get-PrintJob -ComputerName BAKERY-PC-01 -PrinterName 'Kitchen Order Printer'", "Remove-PrintJob -ComputerName BAKERY-PC-01 -PrinterName 'Kitchen Order Printer' -ID 1", 'Set-Service -ComputerName BAKERY-PC-01 -Name Spooler -StartupType Automatic', 'Get-Service -ComputerName BAKERY-PC-01 -Name Spooler | Restart-Service'],
      check: ["Get-PrintJob -ComputerName BAKERY-PC-01 -PrinterName 'Kitchen Order Printer'", 'The print queue is empty, the orders printed, and Services shows Print Spooler: Running, Automatic.'],
      note: 'In PowerShell the same fix is Get-PrintJob, Remove-PrintJob, Restart-Service Spooler and Set-Service Spooler -StartupType Automatic. The old-school way: stop the spooler, delete the files in C:\\Windows\\System32\\spool\\PRINTERS, start it again.',
    },
    findings: [
      { q: 'Why did nothing print, not even the small orders?', opts: ['One stuck job at the front of the queue blocked every job behind it', 'The printer ran out of paper', 'The orders were too small to print'], a: 0, why: 'A print queue is first in, first out. The 400-page poster jammed the front, so the orders waited behind it.' },
      { q: 'Why did you restart the Print Spooler after cancelling?', opts: ['The cancelled job stayed "Deleting" until the spooler let go of it', 'Restarting the spooler buys new ink', 'It deletes every printer from Windows'], a: 0, why: 'The spooler was still holding the stuck job. A restart clears it and the queue starts moving again.' },
      { q: 'What does Startup type: Automatic do?', opts: ['Windows starts the service by itself every time the PC boots', 'The service restarts every 5 minutes', 'The service can never be stopped'], a: 0, why: 'Manual meant the spooler only ran after someone started it, so printing broke after every restart.' },
    ],
    setup(w) { SEC.SC.printJam(w); }, after() { },
    checks: [
      { label: 'The stuck poster is out of the queue', test: w => !queue(w).some(j => j.id === 'j1'), fail: w => queue(w).some(j => j.id === 'j1' && j.status === 'Deleting') ? 'The poster says "Deleting" but it\'s still there. Restart the Print Spooler service so it lets go.' : 'The 400-page poster is still stuck at the front of the Kitchen Order Printer\'s queue. Cancel it.' },
      { label: 'The three orders printed', test: (w, c) => ORDERS.every(([, d]) => printed(w, d)), fail: (w, c) => ORDERS.some(([id]) => cancelled(w, c, id)) ? 'You cancelled a real order! Only cancel the stuck poster: the orders behind it need to print.' : 'The orders haven\'t printed yet. Clear the stuck job and restart the Print Spooler.' },
      { label: 'No real orders were cancelled', test: (w, c) => !ORDERS.some(([id]) => cancelled(w, c, id)), fail: 'You cancelled a customer\'s order. Only the stuck poster needed to go (Cancel all is too much here).' },
      { label: 'The Print Spooler is running', test: w => svc(w, KITCHEN, 'Spooler').status === 'Running', fail: 'The Print Spooler service is stopped. Start it in Services.' },
      { label: 'The Print Spooler starts automatically', test: w => autoStart(svc(w, KITCHEN, 'Spooler')), fail: w => `The Print Spooler's startup type is ${svc(w, KITCHEN, 'Spooler').start}. Set it to Automatic so printing works after a restart.` },
    ],
    targets: [`pc:${KITCHEN}:svc:spooler`, `pc:${KITCHEN}:printjob:*`], verify: [`pc:${KITCHEN}:printq`],
    quickFn: w => ['Kitchen Order Printer queue:'].concat(queue(w).length ? queue(w).map(j => `   ${j.doc.padEnd(32)} ${j.status || 'Waiting'}`) : ['   (empty)'], ['', 'Printed today:'], (pc(w, KITCHEN).printed || []).map(p => '   ' + p.doc), ['', 'Services:'], svcLines(w, KITCHEN, ['Spooler'])),
    chips: ['Print Spooler', 'Kitchen Order Printer'],
  });

  TK.addSide({
    id: 's6', side: true, cert: 'aplus', num: 2006, npc: 'sprout', kind: 'pc', machine: SPROUT, title: 'DriverBoost Pro made it worse',
    from: 'Sprout Nibbles (snibbles), Office',
    body: 'A pop-up said my drivers were "DANGEROUSLY OUT OF DATE" so I installed DriverBoost Pro to fix them. Now my PC is slower, and Windows Update says it can\'t check for updates?? I tried closing DriverBoost in Task Manager but it comes right back. It\'s haunted.',
    need: ['Use Sprout\'s PC, OFFICE-PC-02.', 'In Task Manager, see what DriverBoost is doing. (End task won\'t stick: why?)', 'Uninstall DriverBoost Pro (Settings > Apps > Installed apps). That removes its service too.', 'In Services, set Windows Update back to Manual and start it.', 'Leave Sprout\'s real apps and Windows\' own services alone.'],
    thanks: ['It\'s not haunted any more! And Windows Update found real updates. Like, from Microsoft.', 'I\'ll never trust a pop-up in ALL CAPS again. Cupcake promise number two.'],
    lesson: {
      title: 'Potentially unwanted programs and services',
      why: ['"Driver updaters" and "PC boosters" that find you through scary pop-ups are potentially unwanted programs (PUPs). They rarely help, often slow the PC down, and sometimes break things on purpose so you keep paying.',
        'This one runs a service, DriverBoost Update Service, that watches DBoost.exe and starts it again whenever it closes. That\'s why End task didn\'t stick. Services run in the background with no window, so you check them in the Services console.',
        'It also set Windows Update to Disabled, so Windows can\'t get its real fixes. Real driver updates come from Windows Update or the PC maker\'s website. Uninstall the PUP, then put Windows Update back the way it was: Manual, and running.'],
      words: [['PUP', 'Potentially unwanted program: not quite malware, but nothing you want either.'], ['Service', 'A background program Windows (or an app) runs with no window.'], ['Startup type: Disabled', 'The service can\'t start at all, not even when Windows needs it.'], ['Windows Update service (wuauserv)', 'The service that finds and installs Windows updates. Its normal startup type is Manual: Windows starts it when needed.']],
      guiLabel: 'Task Manager, Settings and Services', guiApp: 'taskmgr',
      gui: ['Open Task Manager. DriverBoost Pro is using lots of CPU. Try End task: it comes back with a new PID.', 'Open Services. Find DriverBoost Update Service: Running, Automatic. That\'s what keeps restarting it.', 'Open Settings > Apps > Installed apps. Uninstall DriverBoost Pro 7. Its service goes with it.', 'Back in Services, double-click Windows Update. It says Disabled. Set Startup type to Manual, press Apply, then Start.', 'Open Task Manager again: DriverBoost is gone and the CPU is calm.'],
      ps: ['Get-Service -ComputerName OFFICE-PC-02 -Name DBoostSvc, wuauserv', 'Set-Service -ComputerName OFFICE-PC-02 -Name wuauserv -StartupType Manual -Status Running'],
      check: ['Get-Service -ComputerName OFFICE-PC-02 -Name wuauserv', 'Services shows Windows Update: Running, Manual, with no DriverBoost Update Service. Then Task Manager shows a calm CPU. (Uninstalling still happens in Settings > Apps.)'],
      note: 'Don\'t "fix" this by disabling random services. Change only the ones you understand, and write down what they were before.',
    },
    findings: [
      { q: 'Why did DriverBoost come back after End task?', opts: ['Its service, DriverBoost Update Service, started it again', 'Task Manager is broken', 'Sprout opened it again'], a: 0, why: 'The service watched DBoost.exe and restarted it. Uninstalling the app removes the service too.' },
      { q: 'What did DriverBoost do to Windows Update?', opts: ['Set the Windows Update service to Disabled, so no security updates', 'Installed every update twice', 'Nothing, Windows Update was fine'], a: 0, why: 'A Disabled service can\'t start at all. That left Sprout\'s PC without security fixes.' },
      { q: 'Where should driver updates come from?', opts: ['Windows Update or the PC maker\'s website', 'Whatever pop-up says "DANGER"', 'A USB stick from the parking lot'], a: 0, why: 'Drivers run with full control of the hardware. Only take them from Microsoft or the maker.' },
    ],
    setup(w) { SEC.SC.driverBoost(w); }, after() { },
    checks: [
      { label: 'DriverBoost Pro is uninstalled', test: w => !pc(w, SPROUT).apps.some(a => a.id === 'adb'), fail: 'DriverBoost Pro 7 is still installed. Uninstall it in Settings > Apps > Installed apps.' },
      { label: 'Its service and program are gone', test: w => !pc(w, SPROUT).svcs.some(s => s.id === 'DBoostSvc') && !pc(w, SPROUT).procs.some(p => p.exe === 'DBoost.exe'), fail: 'DriverBoost is still running in the background.' },
      { label: 'Windows Update isn\'t Disabled', test: w => ['Manual', 'Automatic', 'Automatic (Delayed Start)'].includes(svc(w, SPROUT, 'wuauserv').start), fail: 'The Windows Update service is still Disabled. Set its Startup type to Manual (its normal setting).' },
      { label: 'Windows Update is running', test: w => svc(w, SPROUT, 'wuauserv').status === 'Running', fail: 'The Windows Update service is stopped. Start it in Services (after changing it from Disabled).' },
      { label: 'Sprout\'s real apps are still installed', test: w => ['a6', 'a7', 'a8'].every(id => pc(w, SPROUT).apps.some(a => a.id === id)), fail: 'You uninstalled one of Sprout\'s real apps (Canva, GIMP or VLC)!' },
      { label: 'Windows\' own services are still running', test: w => ['Spooler', 'Dhcp', 'LanmanWorkstation', 'Audiosrv', 'BITS', 'Themes', 'WSearch'].every(id => svc(w, SPROUT, id).status === 'Running'), fail: w => `You stopped ${['Spooler', 'Dhcp', 'LanmanWorkstation', 'Audiosrv', 'BITS', 'Themes', 'WSearch'].filter(id => svc(w, SPROUT, id).status !== 'Running').map(id => svc(w, SPROUT, id).name).join(', ')}. Start it again: only DriverBoost needed to go.` },
    ],
    notes: [{ test: (w, c) => w.log.some(e => e.t >= c.start && e.id === `pc:${SPROUT}:proc:dboost.exe`), msg: 'End task on DBoost.exe never sticks while its service is running. Good detective work if you spotted that!' }],
    targets: [`pc:${SPROUT}:app:adb`, `pc:${SPROUT}:svc:dboostsvc`, `pc:${SPROUT}:svc:wuauserv`, `pc:${SPROUT}:proc:dboost.exe`, `pc:${SPROUT}:startup:stdb`],
    verify: [`pc:${SPROUT}:procs`],
    quickFn: w => ['Installed: ' + pc(w, SPROUT).apps.map(a => a.name).join(', '), '', 'Services:'].concat(svcLines(w, SPROUT, ['DBoostSvc', 'wuauserv', 'Spooler', 'BITS'])),
    chips: ['DriverBoost Pro', 'Windows Update'],
  });

  TK.addLabel((w, id) => {
    let m;
    if ((m = id.match(/^pc:([^:]+):printjob:(.+)$/))) { const p = w.pcs && w.pcs[m[1]], j = p && (p.printers || []).flatMap(x => x.queue).find(x => x.id === m[2]); const doc = j ? j.doc : ({ j1: 'Winter specials poster.pdf', j2: 'Order #1182', j3: 'Order #1183', j4: 'Order #1184' })[m[2]]; return doc ? `the print job "${doc}" on ${m[1]}` : `a print job on ${m[1]}`; }
    if ((m = id.match(/^pc:([^:]+):svc:(.+)$/))) { const nm = { spooler: 'Print Spooler', wuauserv: 'Windows Update', dboostsvc: 'DriverBoost Update Service' }[m[2]]; const p = w.pcs && w.pcs[m[1]], s = p && (p.svcs || []).find(x => x.id.toLowerCase() === m[2]); return `the ${s ? s.name : nm || m[2]} service on ${m[1]}`; }
    if ((m = id.match(/^pc:([^:]+):(printq|svcs)$/))) return m[2] === 'printq' ? `the print queue on ${m[1]}` : `Services on ${m[1]}`;
    return null;
  });
})();
