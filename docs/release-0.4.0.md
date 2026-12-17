# SpareLane 0.4.0 · Preview

## Release assets

- Windows x64 unsigned installer with a bundled Node.js runtime and a tray launcher. The optional traffic control window is the only elevated component.
- Source ZIP for the dashboard, simulator, controller, native code, documentation and tests. Use the dashboard from source if you prefer to review the project before building the native code.

## Changes since 0.3

1. Queue up to 20 direct file downloads with local start times.
2. Select an optional automatic priority group and inspect measured before, during and after rates.
3. Inspect monthly totals, wallet changes, priority sessions and per-file speeds. Export four CSV reports.
4. Keep the manager running in the notification area. Open an optional IPv4 TCP app monitor and request a temporary outbound Windows QoS limit.
5. Existing wallet state is backed up and reused. Prior daily aggregates are preserved. Earlier versions did not record detailed events.

## Rebuild on Windows

Use a clean checkout on Windows x64 with the .NET Framework 4.x compiler, PowerShell, NSIS 3 on PATH and a writable parent folder. Run npm test with Node.js 22 or 24. Review native/build.ps1 before running it in PowerShell. It compiles two GUI executables, downloads the pinned Windows runtime and license, checks the runtime SHA-256, and calls native/setup.nsi. The stage folder is next to the checkout. The installer appears at the repository root. Different compilers and timestamps may yield different binary hashes.

The distributed preview was cross-compiled with Mono and NSIS. The Node binary was checked against the official distribution digest. No code signing certificate is included. No telemetry or update service is installed. Close the traffic window and exit the tray app before uninstalling. Windows Settings → Apps removes program files and shortcuts. Your separate user data stays in your profile.

## Windows acceptance checklist

- Back up state.json, exit 0.3, install as a regular user and verify the same balances, rate limits and history.
- Close the tab and reopen from the tray. Check that no extra server starts. Exit and confirm port 43671 is released.
- Start practice, enable automatic priority for Focus and export a completed boost. Check for before, during and after rates when both transfers remain active.
- Schedule a small trusted public file for a minute ahead, then restart. Check that the file appears once and its URL is removed from the queue.
- Test two ordinary downloads, their hashes, monthly totals and per-file CSV. Do not publish private links, filenames or unredacted activity.
- In a disposable test environment, review [Windows traffic](windows-traffic.md). Observe counters and verify the effect of a temporary outbound rule on a new TCP upload. Test removal, closing, reboot behavior and uninstallation.

The native paths remain experimental until these checks are completed on Windows. No claims of an increase in ISP bandwidth or of system-wide inbound shaping are made.
