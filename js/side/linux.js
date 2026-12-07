// side/linux.js: CompTIA Linux+ side jobs on the Kali VM. s11: a forgotten cron job filled the disk. s12: lock down SSH.
// Both are played in the Kali terminal with real Linux admin commands (df, du, crontab, systemctl, journalctl, chmod, sshd).
(function () {
  'use strict';
  const TK = window.TICKETS, H = TK.H, toolLog = H.toolLog, kread = H.kread;
  const K = () => window.KALI;
  const since = c => (c && c.start) || 0;
  const playerRead = (w, c, re) => w.log.some(e => e.t >= since(c) && re.test(String(e.id)) && e.op === 'read' && e.by !== 'check');
  const oct = m => '0' + (m & 0o777).toString(8).padStart(3, '0');

  // ---------------- s11: the disk is full ----------------
  const LOGS = ['/var/log/auth.log', '/var/log/syslog', '/var/log/kern.log', '/var/log/dpkg.log', '/var/log/journal/system.journal'];
  const caps = w => (K().nodeAt(w, K().CAPDIR) ? K().kids(w, K().CAPDIR).filter(p => !K().nodeAt(w, p).d) : []);
  const disk = w => K().diskInfo(w);

  TK.addSide({
    id: 's11', side: true, cert: 'linuxplus', num: 2011, npc: 'kiwi', term: true, title: 'The Kali VM is out of disk space',
    from: 'Kiwi Byteworth (kbyteworth), IT Lead',
    body: 'Hoo, trouble. I tried to save my notes on the Kali VM and got "No space left on device". The disk was half empty last week! Find out what is eating it, stop it for good, and clean up. Don\'t touch the real logs: we need those.',
    need: ['On Kali, see how full the disk is: df -h', 'Find the folder that grew: du -sh /var/log/*', 'Find what keeps writing there. It happens every minute, so look at the scheduled jobs (cron).', 'Stop it at the source first, then delete what it made. Keep the other logs!', 'Run df -h again to check the space is back.'],
    thanks: ['Over 50 gigabytes free! My notes saved on the first try. Hoo!', 'Saffron says sorry, by the way. She set up that capture for the SugarRAT hunt and forgot about it. A job nobody remembers is a classic way to fill a disk.'],
    lesson: {
      title: 'A full disk, and the job that filled it',
      why: ['When a Linux disk fills up, programs fail with "No space left on device". df -h shows how full each disk is. du -sh adds up what a folder uses, so du -sh /var/log/* points at the folder that grew.',
        'cron runs scheduled jobs. Each user has their own list, called a crontab: crontab -l shows yours, and sudo crontab -l shows root\'s. Here root had a job that started tcpdump every minute, saving office traffic to a new file each time.',
        'Stop the job first, then delete the files. Delete first, and the job just fills the disk again. And delete only what the job made: the other files in /var/log are the system\'s history and your evidence.',
        'ext4 keeps 5% of the disk for root. That\'s why sudo still works on a "full" disk, and why df can say 100% while root can still save.'],
      words: [['df', 'Disk free: how big each disk is, and how much is used.'], ['du', 'Disk usage: how much space a folder and everything in it takes.'], ['cron', 'The service that runs scheduled jobs.'], ['crontab', 'One user\'s list of cron jobs. Five time fields (minute, hour, day, month, weekday), then the command. * means "every".'], ['Reserved blocks', 'The 5% of an ext4 disk kept for root, so the system can still work when users fill it up.']],
      guiLabel: 'Kali Linux', guiApp: 'kali', term: true,
      gui: ['See how full the disk is: `df -h`. Look at the line for / (the main disk).', 'Find the big folder: `du -sh /var/log/* | sort -h`. The biggest is at the bottom.', 'Look inside it: `ls -lh /var/log/mochi-capture | tail`. A new file every minute, made by tcpdump.',
        'Something starts it every minute. Check the scheduled jobs: `crontab -l` (yours), then `sudo crontab -l` (root\'s).', 'Remove the job: `sudo crontab -e`. Delete the tcpdump line (Ctrl+K cuts a line), then Ctrl+O to save and Ctrl+X to exit.',
        'Now delete the captures: `sudo rm -r /var/log/mochi-capture`', 'Check your work: `df -h` and `sudo crontab -l`'],
      ps: [], check: ['df -h shows / well under half full, and sudo crontab -l has no tcpdump line.'],
      note: 'crontab -r deletes ALL of a user\'s jobs, with no "are you sure?". It works here because the capture was root\'s only job, but crontab -e and deleting one line is the safe habit.',
    },
    findings: [
      { q: 'What filled the disk?', opts: ['A root cron job that ran tcpdump every minute, saving captures to /var/log/mochi-capture', 'The system logs grew too big', 'Someone downloaded videos to the home folder'], a: 0, why: 'du showed /var/log/mochi-capture at about 51 GB, and root\'s crontab started tcpdump there every minute.' },
      { q: 'Why remove the cron job before deleting the captures?', opts: ['Otherwise it keeps writing a new capture every minute and fills the disk again', 'Linux won\'t delete files while a job exists', 'The job needs the old captures'], a: 0, why: 'Fix the cause, then clean up. Deleting first only buys you a few minutes.' },
      { q: 'crontab -l said "no crontab for kali". Why?', opts: ['The job was in root\'s crontab. Each user has their own, and sudo crontab -l shows root\'s', 'The job had already been deleted', 'crontab -l only lists jobs that haven\'t run yet'], a: 0, why: 'Crontabs belong to users. The capture ran as root, so it lived in root\'s crontab.' },
      { q: 'The disk was 100% full, but sudo crontab -e could still save. Why?', opts: ['ext4 keeps 5% of the disk for root', 'sudo makes the disk bigger', 'crontab files take up no space'], a: 0, why: 'Those reserved blocks let root fix a full disk. Normal users hit "No space left on device" first.' },
    ],
    setup(w) { K().SC.diskOn(w); }, after() { },
    checks: [
      { label: 'The capture job is gone from cron', test: w => !K().captureJob(w), fail: 'Something still starts tcpdump every minute. Look at root\'s jobs: sudo crontab -l' },
      { label: 'cron itself still runs', test: w => K().svcOn(w, 'cron'), fail: 'cron is stopped. That stops EVERY scheduled job, like log rotation and updates. Start it again (sudo systemctl start cron) and remove just the one job.' },
      { label: 'The old captures are deleted', test: w => caps(w).length === 0, fail: w => `There are still ${caps(w).length} capture files in /var/log/mochi-capture. (If the job was still running, it made more!)` },
      { label: 'The disk has room again', test: w => disk(w).pct < 50, fail: w => `The disk is still ${disk(w).pct}% full. Look for what's big with du -sh.` },
      { label: 'The real logs are still there', test: w => LOGS.every(p => K().nodeAt(w, p)), fail: w => `These logs are gone: ${LOGS.filter(p => !K().nodeAt(w, p)).join(', ')}. They're the system's history and evidence. Delete only what the job made. (Start the job again to get them back.)` },
      { label: 'You measured the disk with df or du', test: (w, c) => toolLog(w, c, 'kali:df') || playerRead(w, c, /^kali:du:/), fail: 'Measure before you delete: df -h shows how full the disk is, and du -sh shows what a folder uses.' },
    ],
    targets: ['kali:*'], verify: ['kali:df'],
    quickFn: w => {
      kread(w, ['kali:df']); const d = disk(w);
      return [`Kali VM disk (/): ${d.pct}% used, ${K().hum(d.avail)} free`, `Capture files in /var/log/mochi-capture: ${caps(w).length}`, `A cron job still starts tcpdump: ${K().captureJob(w) ? 'Yes' : 'No'}`, `cron running: ${K().svcOn(w, 'cron') ? 'Yes' : 'No'}`];
    },
    chips: ['/var/log', '/var/log/mochi-capture'],
  });

  // ---------------- s12: lock down SSH ----------------
  const blob = k => k.split(/\s+/)[1];
  const cfg = w => K().sshdParse(w);
  const svc = w => K().svcOf(w, 'ssh');
  const keyText = w => { const n = K().nodeAt(w, K().AKEYS); return n ? K().textOf(w, n) || '' : ''; };
  const hasKey = (w, k) => K().keyLines(w).some(l => l.split(/\s+/).includes(blob(k)));
  const sshText = w => { const n = K().nodeAt(w, '/etc/ssh/sshd_config'); return n ? K().textOf(w, n) || '' : ''; };
  function settingMsg(w, key, name, want) {
    const r = cfg(w), v = r.vals[key];
    if (r.errs.length) return `sshd_config has a mistake: ${r.errs[0]} Check with sudo sshd -t.`;
    const lines = sshText(w).split('\n'), re = new RegExp('^\\s*' + name + '\\s', 'i');
    const real = lines.filter(l => re.test(l)), noted = lines.filter(l => new RegExp('^\\s*#\\s*' + name + '\\s', 'i').test(l));
    if (real.length > 1) return `There are ${real.length} ${name} lines. sshd uses the FIRST one it finds, and that one says ${v}. Keep one line: ${name} ${want}.`;
    if (!real.length && noted.length) return `#${name} is only a note, so the default applies, and the default is ${v}. Remove the # and set it to ${want}.`;
    if (key === 'permitrootlogin' && v === 'prohibit-password') return 'PermitRootLogin prohibit-password still lets root in with a key. Set it to no.';
    return `${name} is ${v} in /etc/ssh/sshd_config. Set it to ${want} (sudo nano /etc/ssh/sshd_config).`;
  }
  const strictBad = w => [[K().HOME + '/.ssh', '~/.ssh', 700], [K().AKEYS, '~/.ssh/authorized_keys', 600]].find(([p]) => K().nodeAt(w, p) && ((K().modeOf(w, p) & 0o022) || K().ownerOf(w, p) !== 'kali'));

  TK.addSide({
    id: 's12', side: true, cert: 'linuxplus', num: 2012, npc: 'saffron', term: true, title: 'Lock down SSH on the Kali VM',
    from: 'Saffron Whiskerton, SOC Lead',
    body: 'Kiwi turned on SSH on the Kali VM during setup week so people could copy files over, and nobody locked it down after. Root can log in, passwords work, your private key is readable by everyone, and there\'s a key in authorized_keys I don\'t recognize. Read the logs, then lock it down. Keep SSH running: Kiwi still logs in with a key.',
    need: ['On Kali, read the SSH log: journalctl -u ssh. Who logged in, from where, with which key?', 'In /etc/ssh/sshd_config, set PermitRootLogin no and PasswordAuthentication no (it needs sudo).', 'Make your private key ~/.ssh/id_ed25519 private: 600.', 'Remove the key that isn\'t ours from ~/.ssh/authorized_keys. Keep Kiwi\'s!', 'Test the config (sudo sshd -t), restart ssh, and check it still listens on port 22.'],
    thanks: ['That key was from 10.0.0.34: Ziggy\'s LAPTOP-04, the SugarRAT laptop. Whoever controlled that laptop could log in here with no password at all.', 'Root can\'t log in, passwords are off, the stranger\'s key is gone, and Kiwi\'s key still works. That\'s hardening without locking out the people who need in.'],
    lesson: {
      title: 'Hardening SSH',
      why: ['SSH lets people log in to a Linux computer over the network. The server program is sshd, and its settings live in /etc/ssh/sshd_config. A line starting with # is only a note, and then the default applies. For PasswordAuthentication the default is yes!',
        'PermitRootLogin no means nobody can log in straight as root. PasswordAuthentication no means only keys work, so password guessing (like the 3 a.m. tries in the log) gets nowhere.',
        'A key login checks ~/.ssh/authorized_keys. Every public key in that file can log in as you, with no password. An unknown key is a back door. Your private key (~/.ssh/id_ed25519) is like a password: only you may read it (chmod 600).',
        'sshd reads its config when it starts. Test it first with sudo sshd -t (no output means OK), then sudo systemctl restart ssh. A typo plus a restart can lock everyone out.'],
      words: [['SSH', 'Secure Shell: an encrypted way to use another computer\'s command line.'], ['sshd', 'The SSH server. The d is for daemon: a program that runs in the background.'], ['authorized_keys', 'The list of public keys that may log in to an account.'], ['Fingerprint', 'A short hash of a key, like SHA256:abc... The log shows it, and ssh-keygen -l shows it for a key file, so you can match them up.'], ['chmod 600', 'The owner may read and write. Nobody else may do anything. 6 = 4 (read) + 2 (write).']],
      guiLabel: 'Kali Linux', guiApp: 'kali', term: true,
      gui: ['Read the SSH log: `journalctl -u ssh`. Look for "Accepted publickey" and "Failed password". Which address used which key?', 'Match fingerprints to keys: `ssh-keygen -l -f ~/.ssh/authorized_keys`',
        'Edit the server settings: `sudo nano /etc/ssh/sshd_config`. Change PermitRootLogin yes to no, and PasswordAuthentication yes to no. Ctrl+O saves, Ctrl+X exits.',
        'Remove the stranger\'s key: `nano ~/.ssh/authorized_keys`. Cut the ziggy@laptop-04 line with Ctrl+K. Keep kiwi@dc01! Save and exit.', 'Lock your private key: `chmod 600 ~/.ssh/id_ed25519`, then check: `ls -l ~/.ssh`',
        'Test the config: `sudo sshd -t` (no output = OK). Then: `sudo systemctl restart ssh`', 'Check it still listens on port 22: `ss -tln`. And see what sshd really uses: `sudo sshd -T | grep -E \'permitroot|passwordauth\'`'],
      ps: [], check: ['ss -tln shows port 22, and sudo sshd -T shows permitrootlogin no and passwordauthentication no.'],
      note: 'Careful with grep -v ziggy ~/.ssh/authorized_keys > ~/.ssh/authorized_keys. The shell empties the file BEFORE grep reads it, so every key is lost. Use nano, or sed -i \'/ziggy@laptop-04/d\' ~/.ssh/authorized_keys.',
    },
    findings: [
      { q: 'Who used the key that isn\'t ours?', opts: ['Someone at 10.0.0.34: LAPTOP-04, the SugarRAT laptop', 'Kiwi, from DC01 (10.0.0.10)', 'Nobody: it was never used'], a: 0, why: 'journalctl -u ssh shows "Accepted publickey for kali from 10.0.0.34" with the fingerprint of the ziggy@laptop-04 key.' },
      { q: 'Why turn off password logins?', opts: ['Someone guessed passwords for root and admin from 10.0.0.34 at night. With keys only, guessing gets nowhere', 'Passwords are slower to type', 'Keys don\'t work while passwords are on'], a: 0, why: 'The log shows "Failed password for root" and "invalid user admin": someone was guessing.' },
      { q: 'Why chmod 600 your private key?', opts: ['Anyone who can read it can log in as you, like a password', 'It makes the key faster', 'SSH needs keys to be executable'], a: 0, why: '600 means only the owner can read or write it. The ssh program even refuses a private key others can read.' },
      { q: 'You changed sshd_config. Why restart ssh?', opts: ['sshd reads its config when it starts, so the old settings stay in force until then', 'Restarting deletes old keys', 'No reason: changes apply right away'], a: 0, why: 'Until the restart, root logins and passwords still worked. sshd -t first catches typos that would stop it from starting.' },
    ],
    setup(w) { K().SC.sshOn(w); }, after() { },
    checks: [
      { label: 'Root can\'t log in over SSH', test: w => cfg(w).vals.permitrootlogin === 'no', fail: w => settingMsg(w, 'permitrootlogin', 'PermitRootLogin', 'no') },
      { label: 'Password logins are off', test: w => cfg(w).vals.passwordauthentication === 'no', fail: w => settingMsg(w, 'passwordauthentication', 'PasswordAuthentication', 'no') },
      { label: 'ssh is running with the new settings', test: w => svc(w).on && (svc(w).cfg || {}).permitrootlogin === 'no' && (svc(w).cfg || {}).passwordauthentication === 'no',
        fail: w => (svc(w).on ? 'sshd still runs with the old settings. It reads the config when it starts: sudo systemctl restart ssh' : svc(w).failed ? 'ssh failed to start, so nobody can log in. sudo sshd -t shows what\'s wrong in the config. Fix it, then sudo systemctl start ssh.' : 'ssh is stopped, so Kiwi can\'t log in. Start it again: sudo systemctl start ssh') },
      { label: 'Your private key is private', test: w => { const n = K().nodeAt(w, K().PRIV); if (!n) return false; const m = K().modeOf(w, K().PRIV); return !(m & 0o077) && !!(m & 0o400); },
        fail: w => (K().nodeAt(w, K().PRIV) ? `~/.ssh/id_ed25519 is ${oct(K().modeOf(w, K().PRIV))}. Only you should read it: chmod 600 ~/.ssh/id_ed25519` : 'Your private key ~/.ssh/id_ed25519 is gone. Start the job again and change its permissions instead.') },
      { label: 'The stranger\'s key can\'t log in', test: w => !hasKey(w, K().ZIGGY_KEY), fail: 'The ziggy@laptop-04 key is still in ~/.ssh/authorized_keys. Delete that whole line.' },
      { label: 'Kiwi\'s key still works', test: w => hasKey(w, K().KIWI_KEY) && !strictBad(w),
        fail: w => { if (!hasKey(w, K().KIWI_KEY)) return `Kiwi's key (kiwi@dc01) isn't in ~/.ssh/authorized_keys anymore, so Kiwi is locked out.${keyText(w).trim() ? '' : ' The file is empty. (Did > empty it before grep read it?)'} Start the job again and remove only the ziggy@laptop-04 line.`; const b = strictBad(w); return `${b[1]} can be changed by others. sshd ignores keys there (StrictModes), so Kiwi is locked out: chmod ${b[2]} ${b[1]}`; } },
      { label: 'You read the SSH log', test: (w, c) => ['kali:journal:ssh', 'kali:journal:all', 'kali:file:/var/log/auth.log'].some(id => toolLog(w, c, id)), fail: 'Read the SSH log first: journalctl -u ssh (or /var/log/auth.log). It shows who used that key.' },
    ],
    targets: ['kali:*'], verify: ['kali:ss'],
    quickFn: w => {
      kread(w, ['kali:ss']); const s = svc(w), v = cfg(w).vals, run = s.cfg || {};
      return [`ssh: ${s.on ? `running, listening on port ${run.port || 22}` : s.failed ? 'FAILED' : 'stopped'}`, `PermitRootLogin         file: ${v.permitrootlogin.padEnd(18)} running: ${s.on ? run.permitrootlogin : '-'}`, `PasswordAuthentication  file: ${v.passwordauthentication.padEnd(18)} running: ${s.on ? run.passwordauthentication : '-'}`,
        `~/.ssh/id_ed25519: ${K().nodeAt(w, K().PRIV) ? oct(K().modeOf(w, K().PRIV)) : 'missing'}`, `authorized_keys: ${K().keyLines(w).map(l => l.split(/\s+/).slice(2).join(' ') || '(no comment)').join(', ') || 'empty'}`];
    },
    chips: ['/etc/ssh/sshd_config', '~/.ssh/authorized_keys', '~/.ssh/id_ed25519'],
  });

  // ---------------- change-log names and ticket notes ----------------
  TK.addLabel((w, s) => {
    let m;
    if (s === 'kali:df') return 'the disk space (df)';
    if ((m = s.match(/^kali:du:(.+)$/))) return `the size of ${K().tilde(m[1])} (du)`;
    if ((m = s.match(/^kali:cron:(.+)$/))) return `${m[1]}'s crontab`;
    if ((m = s.match(/^kali:svc:(.+)$/))) return `the ${m[1]} service`;
    if ((m = s.match(/^kali:journal:(.+)$/))) return m[1] === 'all' ? 'the system journal' : `the ${m[1]} log (journalctl)`;
    if (s === 'kali:sshd') return 'the SSH config test (sshd -t)';
    if (s === 'kali:ss') return 'the listening ports (ss)';
    return null;
  });
  if (TK.addNote) TK.addNote((w, e) => {
    const id = String(e.id); let m;
    if ((m = id.match(/^kali:cron:(.+)$/))) return e.op === 'delete' ? `On Kali: removed every job in ${m[1]}'s crontab (crontab -r).` : `On Kali: edited ${m[1]}'s crontab.`;
    if ((m = id.match(/^kali:svc:(.+)$/))) {
      const u = m[1];
      const say = { start: `Started the ${u} service.`, stop: `Stopped the ${u} service.`, restart: `Restarted the ${u} service.`, reload: `Reloaded the ${u} service's settings.`, enable: `Set the ${u} service to start at boot.`, disable: `Stopped the ${u} service from starting at boot.`, kill: `Sent signal ${e.d} to the ${u} service.` }[e.op];
      return say ? 'On Kali: ' + say : null;
    }
    if ((m = id.match(/^kali:file:(.+)$/)) && (e.op === 'chmod' || e.op === 'chown')) return e.op === 'chmod' ? `On Kali: set the permissions of ${K().tilde(m[1])} to ${e.d} (chmod).` : `On Kali: gave ${K().tilde(m[1])} to ${e.d} (chown).`;
    return null;
  });
})();
