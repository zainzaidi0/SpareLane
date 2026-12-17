# SpareLane 0.5.0 · Preview

## Upgrade from 0.4

Finish open transfers. Remove any temporary upload rule and close Windows traffic. Right-click the SpareLane tray icon and choose **Exit SpareLane**. Back up the SpareLane folder in your user profile. Run the x64 installer as a standard user or extract the source to a separate directory and use Open-SpareLane.cmd. Use one launcher at a time.

The first upgrade from the 0.4 state format keeps a state.json.v04 copy if none exists. Wallets, saved limits, schedules and history are reused. Scheduled files that became due while the app was closed may start when it reopens. Keep state backups private. To roll back, exit the preview, retain a separate copy of the current profile, reinstall the earlier build and restore the matching state backup if needed. Check pending jobs before restarting.

## What's new

- **Apps** adds an offline curl comparison and an optional 9 MB HTTPS check. Both use the same downstream pacing code as connected apps. No CMD is needed for these checks.
- Compatible clients can use a temporary local proxy with an exact destination and separate session credentials. Their groups share the existing limits, credits, Auto Boost and history. Review [app setup and privacy](apps.md) first.
- The dashboard shows live and active-time average rates. Windows traffic now displays separate rolling averages over up to seven consecutive valid samples. The sampling clock includes time spent reading the previous counter table.
- Per-group wallets remain local. This release does not impose transparent system-wide download limits or raise the speed purchased from an ISP.

## Verification and build

Run npm test on Node 22 or 24 with system curl. On Linux with curl and OpenSSL, node tests/https-lab.js runs two external curl processes against a temporary TLS fixture. It verifies file integrity and automatic priority. Fixture certificates and payloads live in a temporary directory and are removed on exit. They are never installed in the operating system.

For a Windows build, install NSIS 3 and the .NET Framework 4.x compiler on a clean Windows x64 machine. Put makensis.exe on PATH. Use a writable checkout with a writable parent directory. Review native/build.ps1 and run it with PowerShell. It compiles both desktop programs, verifies the downloaded Node runtime against a pinned SHA-256 digest, and packages the runtime and dashboard. The parent stage folder holds build inputs. The setup is emitted at the repository root. Compiler and timestamp differences may change binary hashes.

This preview was cross-compiled with Mono and NSIS. The installer is unsigned. Compare published checksums through a trusted channel. Do not disable OS protections. The local curl check, TLS fixture and browser workflows were tested on Linux. A subsequent [Windows field report](SpareLane-Windows-Performance.md) documents a working dashboard, local and public HTTPS checks, and an Auto Boost with a proxied client. Native rolling counter accuracy and recovery paths still need separate verification.

## Windows checklist

- Launch and confirm previous credits, shared limit and history. Reopen the dashboard from the tray.
- Run Apps → Run local check. Record measured rates and repeat to check variability.
- If desired, confirm the separate internet check. Record all three rates and whether it completed.
- Verify the [temporary proxy](apps.md) with one app. Check the 5 Mbps group ceiling. Disconnect, then verify the previous client settings work again.
- Inspect live and average Windows counters on a long IPv4 TCP transfer. Confirm rule removal before exit.
- Exit the tray and verify all local listeners stop. Windows Settings → Apps removes the installation and keeps user data.
