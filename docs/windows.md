# Windows download test

[Project overview](../README.md) · [How credits work](policy.md)

## First run

1. Install Node.js 22 or 24 if needed. An existing working installation is enough. No npm installation step, admin rights or gateway credentials are required.
2. Use **Extract All** on the ZIP. Open the extracted **SpareLane** folder.
3. Double-click **Start-Windows.cmd**. Press **1** for a local test. The four phases take about ten seconds.
4. Check the Desk column in Normal, Boost and Restore. Wallet shows Desk credit in MB. Seconds and Total show each phase duration and aggregate Mbps. A timestamped CSV appears in the same folder if it is writable.
5. For an optional real internet download, start the launcher again. Press **4**, then **Y** for the smaller profile, or **2** then **Y** for the 150 Mbps profile. The service can see your public IP address. Skip this mode on a metered link or if your network policy prohibits speed tests.

You can also open Command Prompt in the extracted folder. Run one of the following commands. The internet command starts the download immediately.

| Mode | Command | Data |
| --- | --- | --- |
| Local | `node windows/run.js --local` | Real HTTP over 127.0.0.1. No internet downloads |
| Smaller internet | `node windows/run.js --internet-small` | Three HTTPS requests to speed.cloudflare.com, up to 80 MB of response payload plus network overhead |
| Internet | `node windows/run.js --internet` | Three HTTPS requests to speed.cloudflare.com, up to 195 MB of response payload plus network overhead |

Close the terminal or press Ctrl+C to abort. No background service or network rule is installed. If the launcher is blocked, follow your organization's policy. The Node commands above are available for reviewed source code. Do not disable security settings.

## Zero wallet on Windows

First check that the console says **0.2.2**. In 0.2.0 a single buffer of 64 KiB available every 15 ms could limit each transfer to about 35 Mbps. That is below the 50 Mbps base share. The new reader responds to data arriving between timer ticks and counts only bytes consumed within the allowance. The wallet still requires genuine borrowing.

Try **1** again. If both active streams in Earn remain below 50 Mbps, try **3** or run `node windows/run.js --light`. This separate 45 Mbps offline profile uses 15 Mbps shares. Expect about 4.5 MB earned and Desk rates of 22.5, 30 and 22.5 Mbps for Normal, Boost and Restore. The lower profile checks the same policy at lower rates. It does not establish capacity at 150 Mbps. Both local profiles stay on this computer.

## Interpreting the comparison

Starting in 0.2.2 the Boost row ends at the first timer tick that detects credit depletion. In earlier releases the entire 2.4-second interval was averaged, including ordinary reads after expiry. A row labeled NoBoost indicates there was no usable balance. Restore is a fresh ordinary interval.

For example, if Desk has 7.24 MB and reads 50 Mbps above its share, the balance covers about 1.16 seconds. That is shorter than a full priority window. Actual timing depends on scheduling and read rates.

The program labels the comparison inconclusive if a phase delivers less than 90% of the test pool, if the ordinary Desk rates differ by over 10% of their target, if priority lasts under half a second, or if the debit or expected rate shift is missing. These are diagnostic thresholds. A warning does not identify a fault with any specific network component.

**Option 4** uses 60 Mbps shared among three streams, or 20 Mbps each before borrowing. With sufficient throughput expect about 6 MB of credit and Desk readings near 30, 40 and 30 Mbps. Use this smaller workload to check behavior with less data. It cannot verify that the full 150 Mbps workload will be sustained.

## What to look for

The scheduler controls three transfers at a combined target of 150 Mbps. This leaves headroom on a roughly 300 Mbps link. A device has a 50 Mbps base share. All three streams run on the same PC, with the following ideal application read rates.

| Phase | Desk Mbps | Backup Mbps | Phone Mbps | Desk wallet at end |
| --- | ---: | ---: | ---: | ---: |
| Earn | 0 | 75 | 75 | ~15 MB |
| Normal | 75 | 75 | 0 | ~15 MB |
| Boost | 100 | 50 | 0 | ~0 MB |
| Restore | 75 | 75 | 0 | Remaining balance |

The first phase lasts about 2.4 seconds. Desk contributes up to 50 Mbps, worth roughly 15 MB. With Phone idle, ordinary sharing gives Desk and Backup 75 Mbps each. Desk can spend its balance to take the entire available surplus temporarily. The maximum boost is 2.4 seconds in this short test. It ends early if credit runs out. Small residual balances are normal.

The timer uses elapsed time. The runner reads each paused response within a byte allowance and measures the actual bytes returned. It discards the payload. Scheduling delays, socket buffers, TLS, latency and an overloaded endpoint can make observed rates differ from targets. Download bytes can enter OS buffers before a phase starts. These are application read rates, not wire-speed measurements. The CSV reports bytes consumed, which can be less than billable data.

The test exercises the shared allocation and settlement engine with real streams. It does not shape a second computer, prioritize your browser, measure upload or ping, change Wi-Fi settings, or test the Linux controller. An independent speed test will not inherit the boost.

## If it doesn't work

- **Node not found** — reopen Command Prompt and run `node -v`. Use a compatible Node installation.
- **Missing files** — extract the entire new archive into its own folder. Keep windows/run.js beside the other project files in its original subfolder.
- **Inconclusive or limited throughput** — run local mode first. Close busy applications. If local is good and internet is slow, the path or endpoint may be limiting the download.
- **HTTP error or timeout** — the optional [Cloudflare endpoint](https://github.com/cloudflare/speedtest) may be rate limited, blocked or unavailable. The runner does not automatically retry, bypass certificate errors or follow redirects. The whole test times out after 30 seconds.
- **No CSV** — extract into a writable folder. The console still prints the readings.

When reporting a problem, share the four rows, mode and Node version. Remove identifying information from any screenshots. There is no need to share your IP address.

## Verification boundary

Development checks used Node on Linux, real local HTTP sockets and automated tests. Windows Command Prompt and the external service were not exercised in that environment. This is an experimental cross-platform test with a Windows launcher.
