# SpareLane Desktop · 0.5.0

[Overview](../README.md) · [Windows traffic](windows-traffic.md) · [Policy](policy.md) · [Windows test lab](windows.md)

[Connect an app and run the download check](apps.md) · [Upgrade from 0.4](release-0.5.0.md)

## Upgrade and launch

Finish transfers, close Windows traffic, then exit the previous tray app or stop the source console with Ctrl+C. If upgrading, keep a separate copy of your existing state file. The first 0.3 upgrade also saves a local state.json.v03 snapshot if one does not exist. Existing wallets, history, limits and daily totals carry over. Earlier installations did not record the new detailed events and these cannot be reconstructed from daily totals.

**Installer** — Use the x64 setup on a Windows 10 or 11 PC with .NET Framework 4.8. The unsigned preview installs under your user account and includes Node.js. The desktop shortcut opens your default browser. The tray icon keeps the program running. Double-click the icon to reopen, or use its menu to exit. The optional Windows traffic tool is separate. Read [Windows traffic](windows-traffic.md) before requesting administrator privileges.

**Source ZIP** — Extract all files to a separate folder. Reuse Node.js 22 or 24 from the earlier release. Double-click Open-SpareLane.cmd. Leave the console open. If needed, paste the complete private console link into your browser on this PC. Do not share it. This source launcher runs the dashboard without the compiled tray or Windows traffic utility.

On either edition, choose **Try practice** and set **Auto Boost** to **Focus**. After a few seconds, the sample rates should change from 30 and 30 Mbps to 40 and 20. End the boost. Open **History** to inspect the completed priority session and wallet activity. Practice has separate settings and sample balances. Exit practice before adding real downloads.

## Scheduling, automation and reporting

- **Schedule file** takes a group, local start date and direct HTTPS URL. It holds up to 20 one-time jobs for dates within a year. Use public links only. The full URL including path is saved in plain text until the job starts or is removed. Query strings, fragments and embedded credentials are rejected. The app does not wake a sleeping PC. A due entry waits for an available group while SpareLane runs. After a restart overdue entries may begin immediately. Exit practice to let schedules run. A job is removed before starting to avoid repeating a transfer. Connection failures need a manual retry.
- **Auto Boost** defaults to Off. Select one group to permit automatic spending. It needs at least 5 MB of credit, an active transfer, another competing job, and surplus that would increase its allocation. After about two seconds of sustained eligibility the priority window can last up to 30 seconds. A 60-second cooldown follows any boost in that session. End boost stops the current window. Select Off to prevent future automatic boosts. Ordinary borrowing remains free.
- **Live comparison** shows the most recent ordinary sample and the running average during priority. Each group shows measured rates and its scheduling target separately. History records the next ordinary sample if the same job is still transferring shortly after. A blank reading means no comparable sample was available. These are application-level measurements, not a controlled speed benchmark.
- **Monthly overview** uses available daily totals by UTC calendar month. Select the month in History. Up to 400 active days are retained. Transfer totals include cancelled and failed partial reads. Net wallet movement can be checked by subtracting credits spent from earned.
- **CSV reports** cover daily usage, completed priority sessions, wallet changes and per-file outcomes. File averages use active read time. Adjacent wallet changes for one group, direction and filename are grouped into intervals of up to ten seconds. The UI shows 40 recent wallet entries and 20 recent priority sessions. Exports cover up to 1,500 wallet entries, 150 priority sessions and 100 file outcomes. Records rotate. Export before you need a long-term archive. Reports may contain filenames.

## A real two-file example

Use two large public HTTPS files you trust and are entitled to download. Pick direct links to files, not pages that contain buttons. Download size counts against your data plan. For a slow-motion experiment set **Edit** to 12 Mbps before starting. For normal use choose a limit comfortably below your measured connection rate. The default 60 Mbps controls the combined SpareLane reads. It does not reserve network capacity.

1. Choose **+ Add download**, choose **Backup**, paste the first file URL and start. Keep Focus and Media idle. Let Backup run above its base for at least ten seconds.
2. Add a second file in **Focus** while Backup is still running. Keep Media idle. Click **Boost** on Focus once both downloads are active. Watch the wallet balance and each group's rate. Click **End boost** to restore ordinary sharing early.
3. Open **History**. The most recent download entries show the final state, file name, byte count and SHA-256 of successful downloads. Check any trusted publisher's checksum separately. **Export CSV** saves daily totals.

| Shared cap | Base per group | Two busy groups | Focus priority | Backup during priority |
| ---: | ---: | ---: | ---: | ---: |
| 12 Mbps | 4 | 6 each | 8 | 4 |
| 60 Mbps | 20 | 30 each | 40 | 20 |
| 150 Mbps | 50 | 75 each | 100 | 50 |

These are target rates assuming both sources can keep up. For example, a sustained 60 Mbps Backup transfer has 40 Mbps above base. The two idle groups earn about 2.5 MB per second each. Ten seconds earns Focus about 25 MB, enough for roughly ten seconds of priority at 40 Mbps. Fair borrowing is free. All traffic above base is charged during priority. There is no fee or paid credit.

## Controls and interpretation

- **PC network activity** samples available Windows Ethernet and Wi-Fi adapter counters about once a second. They include other processes, local transfers and possibly virtual adapter traffic. Multiple adapters can count the same traffic twice. A VPN or unavailable counters may distort or hide the chart. These rates reflect current activity. Practice replaces the chart with two simulated series.
- **SpareLane limit** is an application-level target between 3 and 1000 Mbps. It governs managed files and connected app sessions. The separate diagnostic check has its own limits. Per-group **Auto** allows borrowing up to the pool. Set 1–1000 Mbps to impose a ceiling or enter 0 to restore Auto. Changing limits or pausing ends an active boost.
- **Boost** needs credit, another competing transfer and surplus capacity. A single download already gets all available capacity up to its limit. With three unrestricted busy groups there is no spare share. Hover over a disabled Boost for details.
- **Pause** suspends reads on the existing connection. Resume is best effort within the current session. A remote server can close an idle connection. Partial files cannot resume after a restart. **×** cancels and removes the partial file. Each group accepts one managed file or one app proxy. Pause applies to managed files.
- **History** counts actual application bytes, including bytes consumed before cancellation or failure. Daily totals use UTC. The exporter includes up to 400 active days. The transfer list holds the last 100 outcomes.

## Where files and settings go

Open File Explorer and paste `%USERPROFILE%\SpareLane\Downloads`. Files have unique names prefixed with SL-. A file with an unrecognized extension receives .download. Supported suffixes include ZIP, PDF, text, common image, audio and video formats, and several archive formats. A familiar extension or a hash alone does not authenticate content. Check files before opening them.

The local file `%USERPROFILE%\SpareLane\state.json` stores balances, group ceilings, pool limit, local filenames, hashes, timestamps and recent activity. Immediate download URLs are not saved. Scheduled URLs are kept in the local file until dispatched or removed. Close the app before backing up or resetting state. Renaming that file resets wallets and history on the next launch. It does not delete completed downloads. Never publish the state file or your private console URL.

**Finish downloads before exiting.** Closing a tab leaves the process running. Exiting the tray or using Ctrl+C in the source launcher cancels unfinished jobs and flushes state. A forced shutdown can leave .part files and lose the last few seconds of accounting. Remove abandoned partial files only after the process is stopped.

## Supported links and common problems

| Symptom | What to check |
| --- | --- |
| Browser says offline | Keep the console running. Reopen its current full link. The session key changes on restart. |
| Port busy | Look for the original launcher. Only one process can use local port 43671 at a time. |
| Counters unavailable | Wait a few seconds. PowerShell or adapters may be unavailable. Managed transfers still work. |
| File fails to start | Use direct public HTTPS on port 443 with public IPv4 DNS, no sign-in, private host, HTML page or proxy requirement. The client checks each redirect, up to five. A file is capped at 10 decimal GB. |
| Cannot finalize | Check disk space, write access and a local Windows NTFS user folder. The Windows saver adds an internet zone tag before renaming the file. |
| Download stalls | A connection attempt times out after 30 seconds. A running stream with no data for 60 seconds stops. Retry from the beginning using a fresh link. |
| Lower rates than the table | The server, upstream traffic, storage, CPU and buffering affect delivery. Allocation uses active jobs and configured ceilings. A slow origin may leave capacity unused. |

Credits are local scheduling preferences for groups on a trusted PC. Half-second sampling can produce small overruns when a balance runs out. A small positive balance may fund less than a second. This project does not provide billing, tenant isolation, cross-device identity, a background Windows service or ISP speed upgrades.
