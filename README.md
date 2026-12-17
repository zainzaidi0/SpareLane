# SpareLane

[![Checks](https://github.com/zainzaidi0/SpareLane/actions/workflows/check.yml/badge.svg)](https://github.com/zainzaidi0/SpareLane/actions/workflows/check.yml)
[![Windows](https://img.shields.io/badge/Windows-v0.5.0_Beta-0078D4)](https://github.com/zainzaidi0/SpareLane/releases/tag/v0.5.0)
[![License](https://img.shields.io/badge/License-MIT-8A2BE2)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Try_Now-00875A)](https://zainzaidi0.github.io/SpareLane/)

**Give the urgent download a turn.**

A background archive is running when you need a file for a meeting. SpareLane lets you temporarily give that download priority, then automatically returns to ordinary sharing. Idle groups earn credits when their spare bandwidth gets used.

[Windows field report](docs/SpareLane-Windows-Performance.md) · [Connect an app](docs/apps.md) · [Desktop guide](docs/desktop.md) · [Simulator](#try-it-in-30-seconds) · [Policy](docs/policy.md) · [Linux lab](docs/linux.md) · [Contribute](CONTRIBUTING.md)

![Local curl download comparison using the Apps tab](docs/apps.png)

**First Windows field result.** During a 24.96-second Auto Boost, Focus averaged 3.99 Mbps after a 3.00 Mbps ordinary sample. Backup gave up part of its share within a 6 Mbps pool. [See the measurements, wallet reconciliation and limitations](docs/SpareLane-Windows-Performance.md).

**Try it in ten seconds.** Launch the desktop manager, open **Apps** and select **Run local check**. A real curl process downloads the same data three times at limits of 10, 5 and 10 Mbps. The check runs entirely on your computer. The chart above shows one Linux loopback run.

**Use your own client.** Assign a compatible HTTPS downloader to a group through a temporary, authenticated local proxy. Your chosen app and the manager can now compete for the same pool. One public hostname per group is supported. Apps that bypass the proxy are unaffected. [Setup, privacy and recovery](docs/apps.md)

## Start on Windows · 0.5.0 preview

**Windows installer** — Use the x64 setup for the tray app and bundled runtime. Open SpareLane from the desktop shortcut. Double-click the tray icon to reopen. Right-click it for an optional [Windows traffic window](docs/windows-traffic.md) covering established IPv4 TCP connections and temporary outbound limits. The installer is unsigned. One Windows user tested the download workflow. Additional environments and recovery paths still need verification. Review the [release notes](docs/release-0.5.0.md).

**Source ZIP** — The instructions below launch the local dashboard directly.

Extract the ZIP and double-click **Open-SpareLane.cmd**. Keep the terminal open when running from source. Node.js 22 or 24 is required. No npm packages, account, browser extension or administrator rights are needed.

- **See it first.** Select Try practice, then Boost on Focus. Two simulated streams share 60 Mbps. Exit practice to return to the real manager.
- **Use your files.** Start a large direct HTTPS file in Backup. Let it run above its base for a few seconds. Add another file to Focus while Backup is active. Click Boost. Each group can host one file.
- **Control the trade-off.** Set a shared cap and individual group ceilings. Pause, resume or cancel. Check adapter traffic and per-group rates separately. Wallets, settings and usage history survive restarts.
- **Find results.** Completed files go to `%USERPROFILE%\SpareLane\Downloads`. History shows SHA-256 hashes and exports daily usage to CSV. Finish transfers before stopping the terminal.

Use **Schedule file** to start a public download later. The URL is stored locally until it runs or is removed. Turn on **Auto Boost** for one group to spend credits automatically when contention lasts two seconds and at least 5 MB is available. Visit **History** for monthly summaries and CSV exports of wallet changes, completed boosts, individual files and daily totals.

The desktop UI runs locally in the default browser. It controls files added through SpareLane and connections explicitly routed through a group proxy. The separate Windows tool can request an outbound limit for a chosen application after explicit confirmation. The transfer mode is experimental. Read [supported links, data storage and limitations](docs/desktop.md) before using it.

## Practice without a network

![Two practice transfers with earned priority](docs/desktop.png)

## Separate download test lab

Extract the entire ZIP. With Node.js 22 or 24 installed, double-click **Start-Windows.cmd**. Choose **1** to run three real HTTP streams on this computer. If the wallet stays at zero, try **3** for the lighter 45 Mbps local profile. Choose **4** for a smaller 60 Mbps internet test (up to 80 MB plus overhead). Both internet modes ask for confirmation. Choose **2** and confirm with **Y** for an optional Cloudflare internet download of up to 195 MB plus overhead. The program prints measured rates and writes a CSV beside the launcher. No admin access or router configuration is needed.

[Windows guide and expected results](docs/windows.md) · [Source](windows/run.js)

Only the test downloads are paced. Desk, Backup and Phone are three streams on one computer. The test measures application reads and does not alter the speed of other apps. The optional internet test uses a third-party endpoint. Local mode works offline.

## Try it in 30 seconds

1. Download the repository as a ZIP, extract it and open **index.html** in a browser. Keep the extracted files together.
2. In **Studio**, leave **Edit desk** selected. Press **Boost for up to 30s**. Watch Edit desk and Backup trade places in the queue.
3. Choose **Full house**. Each device needs at least its share, so a boost cannot help. Reduce one device's demand and try again.
4. Select **Quiet hours**. Notice that nobody earns credits until someone needs the unused share.

The simulator runs offline, requires no installation and makes no router changes. All balances are examples. The only download is a CSV you explicitly export. To share the demo as one file, run `node tools/build.js` and open `dist/SpareLane.html`.

## What did the boost buy?

A 100 Mbps shared link has four equal shares of 25 Mbps. In this example a video call and a phone leave 40 Mbps to borrow. Both downloads want more than their shares.

| Policy | Edit desk | Backup | Video call | Phone | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fixed limits | 25 | 25 | 4 | 6 | 60 |
| Equal borrowing | 45 | 45 | 4 | 6 | 100 |
| Edit desk spends credits | **65** | **25** | 4 | 6 | 100 |

Rates are modeled in Mbps. Over 30 seconds, Edit desk receives **75 MB more** than under equal borrowing. Backup receives **75 MB less**. Both policies use the same total capacity.

**Where did the credits come from?** In a preceding minute the desk used just 5 Mbps and another device used the 20 Mbps it left available. That earned 150 MB of credit. The 30-second boost consumes 150 MB because all 40 Mbps above the base share are metered during priority. Run the calculation with `node tools/compare.js`.

## Pick the right tool

| Tool | What it does | Changes a network? |
| --- | --- | --- |
| [Desktop manager](docs/desktop.md) | Save real files, control speed, view PC traffic and use persistent credits | Managed files and opted-in downloads |
| [Browser simulator](index.html) | Explore four scenarios, sliders, a 60-second graph and temporary priority | No |
| [Download test](docs/windows.md) | Measure real streams within a controlled budget | Only its own transfers |
| [Trace replay](docs/replay.md) | Compare three policies using one demand CSV, starting at zero credit | No |
| [Linux planner](linux/example.json) | Print the exact traffic-control commands for a configuration | No |
| [Linux controller](docs/linux.md) | Monitor class counters and change HTB borrowing priority on a dedicated Linux interface | **Yes, explicit apply only. Experimental** |

A wallet records a claim on future priority. It cannot store network speed, increase a purchased ISP limit or guarantee a faster transfer. If nobody competes for spare capacity, ordinary borrowing already works. A single-user connection gets little value from this policy.

### Developer quick start

Use Node.js 22 or 24 and system curl for the integration tests. The core tools have zero npm dependencies. No install step is required.

```sh
npm test
node tools/compare.js
node tools/replay.js examples/studio.csv 100
node linux/cli.js linux/example.json
node tools/build.js
```

Run the commands from the repository root. Use `npm start` to launch the local download manager.

### Read before trying Linux

The controller is a separate terminal tool for an administrator. The browser has no privileged connection to it. It supports a dedicated Linux LAN-facing interface with a single **noqueue** root, IPv4 destination rules and session-only wallets. It shapes outbound traffic on that interface, normally downloads at a routed gateway. Unmatched traffic including IPv6 shares a separate 5% ceiling. Never test on a production or remote management path.

The simulator is an idealized model. Linux HTB and sampled counters approximate that policy. **Live throughput and fairness are unverified on physical hardware.** Start with the [isolated lab and recovery instructions](docs/linux.md). The [test matrix](docs/testing.md) explains what each check can establish.

### Help answer the open question

Would someone who shared capacity yesterday accept a slower backup today in exchange for a shorter urgent download tomorrow? Try a competing workload and open a **Field report** issue. Include the link rate, anonymous demand pattern, and which device gained or lost time. If you found the experiment useful, a star helps others discover it.

Potential contributions include anonymized traces, tests on different Linux kernels and measured comparisons against fair queueing. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

### Background

The question of fairness over time draws on [Karma, OSDI 2023](https://www.usenix.org/conference/osdi23/presentation/vuppalapati). SpareLane uses a simplified credit policy with ordinary free borrowing. [Linux HTB](https://man7.org/linux/man-pages/man8/tc-htb.8.html) supplies the experimental gateway scheduler. The comparison baseline is a max-min model, not a benchmark against any router brand.

[MIT license](LICENSE) · Built by Zain Haider
