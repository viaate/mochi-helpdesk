# Mochi Help Desk

A free, cozy IT help desk training game. You're the new intern at Mochi Co., a little bakery cafe full of critters. Walk around the office, take tickets from coworkers, and fix them at your desk on a Windows 11 style PC with a pretend Active Directory server.

**Play:** https://viaate.github.io/mochi-helpdesk/

## What you learn

- Active Directory Users and Computers: unlocking accounts, resetting passwords, groups, OUs, disabling leavers, lost laptops
- The real ActiveDirectory PowerShell cmdlets (`Get-ADUser`, `Unlock-ADAccount`, `Set-ADAccountPassword`, `Add-ADGroupMember`, `Move-ADObject`, ...), with the same parameters and error messages
- Help desk habits: write a ticket note, check your work after every change, and only change what the ticket asks for

Each ticket is graded on the server itself, with three stars: fixed it, checked your work, and tidy (nothing else touched).

## Controls

- Walk: arrow keys or WASD (hold two to walk diagonally). Shift to run.
- Talk / use: Space, Enter or Z
- Ticket guide: L, or the Guide button
- Menu: Esc or M
- On the PC: it works like Windows 11. Apps are on the desktop, taskbar and Start menu. The Mochi IT Wiki has every guide and a PowerShell cheat sheet.

Touch screens get an on-screen pad.

## Is it a real server?

No. DC01 is a simulated Active Directory domain (`mochi.local`) that runs entirely in your browser, so there's nothing to install and nothing to pay for. When you want the real thing, Windows Server has a free 180-day evaluation you can run in Hyper-V or VirtualBox.

## Running it locally

It's plain HTML, CSS and JavaScript with no build step. Open `index.html`, or serve the folder:

```
python -m http.server 8737
```

Progress is saved in your browser's localStorage.

## Credits

All art is drawn in code (pixel sprites made at runtime). Characters, story and tickets are original. Fonts: Pixelify Sans, Nunito and JetBrains Mono from Google Fonts.
