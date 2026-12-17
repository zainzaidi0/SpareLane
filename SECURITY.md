# Security policy

The browser simulator is local and has no network-control channel. The Linux controller executes traffic-control commands with administrative privileges. Review source and configuration before use, use a trusted copy in a disposable VM and keep a separate recovery console.

Do not submit credentials, public addresses, router exports, identifying traces or sensitive vulnerability details in public issues. Use GitHub private vulnerability reporting on the repository when enabled. If it is unavailable, open a minimal issue asking the maintainer to enable it without sharing reproduction details.

This is an experimental release without a production security audit. Never grant a web server, untrusted plugin or arbitrary script administrative access to the controller.

## Desktop mode

The local UI binds to 127.0.0.1:43671 and requires a random per-launch key for state and actions. Actions also check the browser origin. Keep the console URL private. Do not forward the port or expose the dashboard to a LAN. Windows adapter monitoring uses a fixed read-only PowerShell script. File requests originate on your PC and external servers can observe your IP.

Only use files from trusted sources. The direct downloader restricts destinations to public IPv4 HTTPS hosts and checks each redirect. It does not inspect file contents for malware. Partial data and local history may be sensitive. See [desktop storage](docs/desktop.md) before sharing logs.

## 0.4 scheduling and native Windows controls

Queued public URLs including paths are stored unencrypted in state.json. Do not schedule secret links. Backups, reports, private dashboard links and local history can reveal sensitive information. Never expose the dashboard port to your LAN. The per-user installer is unsigned. Review the source and use a trusted build. The traffic utility is elevated separately after explicit user action. It has no control interface from the web app. Its temporary outbound rule can affect all processes using the same executable name. See docs/windows-traffic.md for limitations and recovery.

## Temporary app sessions

Only enable the proxy for trusted software on a trusted PC. Bindings use loopback, random ports and session-specific credentials. Only a single approved CONNECT destination on port 443 is accepted per session. Public IPv4 answers are checked before connecting to a pinned address. This is a routing boundary at connection setup. It cannot authenticate an executable, inspect the TLS payload or isolate users from one another. Keep the dashboard key, proxy password and copied commands out of screenshots and issues. App labels are recorded in local history. See [cleanup and privacy](docs/apps.md).

The built-in check calls system curl directly with fixed arguments and a private configuration over stdin. Its offline mode uses a separate in-process fixture mapped to loopback. That mapping is unavailable to user-defined app sessions. Internet mode contacts Cloudflare only when requested. Neither mode changes the system proxy.
