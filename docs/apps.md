# App downloads · Windows preview

[Desktop guide](desktop.md) · [Windows traffic](windows-traffic.md) · [Verification](testing.md)

Use **Apps** for two different tasks. The check measures an external curl process with disposable data. A local proxy lets a compatible download client join one of your three real group wallets. Neither option changes Windows proxy settings, installs a certificate or requires administrator access.

## Measure the effect first

1. Finish running jobs and disconnect app sessions. Exit practice. Open **Apps → Run local check**.
2. Wait about 10 seconds. Each phase starts a fresh system curl process. It downloads exactly 3,000,000 bytes through a temporary HTTP CONNECT tunnel to an in-memory source on your PC. A test-only destination maps to loopback. The test uses plain HTTP inside the local tunnel and works offline.
3. Read **Before**, **Limited** and **Restored**. The test switches its own cap from 10 to 5 to 10 Mbps. The first and last phases are capped controls. It does not measure your ISP maximum. A typical local result is close to 10, 5 and 10 Mbps, with about 2.4, 4.8 and 2.4 seconds per phase. The average is 24 megabits divided by curl's total seconds, including connection setup. Hover over a rate to see elapsed time.
4. Optionally select **Internet check** and confirm. The same three stages request 9 MB total plus overhead over HTTPS from speed.cloudflare.com. Cloudflare sees your IP. Internet latency, slow sources, existing policies and CPU load can lower the measured rates. A completed check confirms that curl reported HTTP 200 and the expected size for all three downloads. Compare the rates before drawing conclusions.
5. **Stop check** ends the child process and closes the test listener. A check runs independently of group limits and credits. The graph may reflect its traffic. Schedules wait while the check runs. The result stays in memory until the next check or app exit.

![An actual local check on a Linux development machine](apps.png)

## Connect an external client

For one application per wallet, assign a different group to each client. There are three groups. A group can run one managed file or reserve one app session. The label helps you identify it. SpareLane identifies clients by the proxy credentials they use, without checking the executable name.

1. Open **Downloads**. For a first experiment choose **Edit** and set the shared cap to 12 Mbps. Set the Focus limit to 5 Mbps by clicking its Auto button. Write down your old values for later.
2. In **Apps** choose Focus and enter an app label and a single public hostname. For a curl trial, keep the defaults. Click **Create local proxy**. Find the details again under **App connections → Settings**.
3. For the default Cloudflare host, **Copy curl test** copies a Windows Command Prompt command for one 10 MB HTTPS download plus overhead. The command includes a short-lived proxy password. Paste it into a private CMD window only. Do not post it or share a screenshot of it. The command discards the received file. Expect roughly 16 seconds or longer at 5 Mbps. The address and credentials apply only to that command. Clear the clipboard and close the terminal afterwards.
4. For another supported client, use the supplied local HTTP proxy address, username and password in that client's own HTTPS proxy settings. Some clients want the host 127.0.0.1 and port separately. The app must use HTTP CONNECT with Basic proxy authentication. Use trusted HTTPS destinations. Leave certificate verification enabled.
5. Check the connection count, live rate, average and credit balance in **Apps**. Select **Manage limits & boosts** to change the group ceiling or use Boost. The external client handles its own saved files, cancellation and retries. Data forwarded through a real app session counts toward group activity, including the copied curl example.
6. Restore the client's previous proxy configuration before clicking **Disconnect**. Disconnect closes all sockets in that session. A listener closes after five minutes without any established tunnels. A tunnel with no data times out after about two minutes. Exit the tray app to close all listeners. Old addresses and passwords cannot be reused after a restart. Restore your old limits in Downloads.

## Try competing downloads

Set the shared cap to 60 Mbps and both group limits to Auto. Use a fast source and sufficiently large files. Connect a background client in Backup first. If it uses the full pool, Focus and Media each earn about 2.5 MB per second. Wait until Focus earns at least 5 MB. Set Auto Boost to Focus. Start a second client on its own Focus connection or add a managed Focus file. Keep Media idle.

With two busy groups the ordinary targets are 30 and 30 Mbps. Two seconds of eligible demand can trigger priority. Focus gets a 40 Mbps target and Backup retains 20 Mbps. The wallet charges Focus for traffic above its base of 20 Mbps during priority. When credits run out, both return to ordinary sharing if both are still busy. Select Off to disable future automatic boosts. See History for the completed session. Physical throughput depends on both endpoints and the PC.

## Limits and troubleshooting

| Symptom | Explanation or remedy |
| --- | --- |
| No traffic on the group | Check the selected client's HTTPS proxy settings and bypass list. Only explicitly routed connections participate. Windows traffic may attribute the external socket to node.exe. |
| Proxy error 407 | Reopen Settings and use the current username and password. |
| Proxy error 403 or 405 | Only CONNECT to the exact approved host on TCP 443 is accepted. Plain HTTP, another CDN hostname or redirects to other hosts can fail. |
| Proxy error 502 | Check connectivity and DNS. The tunnel requires a public IPv4 address. Local or mixed private answers are rejected. |
| The check fails | Confirm that curl.exe is available in Windows System32, or /usr/bin/curl on Linux. Try the local check first. Each phase times out after 45 seconds. |
| The chart differs from curl | Proxy counters include encrypted bytes and TLS negotiation. App averages count active scheduling time. Curl uses actual payload and whole elapsed time. Adapter readings include other traffic. |
| My browser or game is unaffected | This preview supports explicitly configured TCP tunnels. Other traffic, including UDP, QUIC and apps that ignore proxy settings, stays outside the group. Avoid a global proxy for general browsing. |

The listener accepts up to 16 connections. They share a single downstream allowance. Uploads in the tunnel are forwarded without pacing. The separate Windows traffic tool can request temporary outbound QoS for regular applications. Avoid limiting node.exe because that could affect the entire manager. A host restriction applies to the CONNECT destination. A shared IP can serve other names, and SpareLane does not decrypt or enforce the contents of the tunnel. Use this on a trusted single-user computer.

The dashboard key, session password, copied test command and browser storage are private. The application does not persist the proxy hostname or password in its wallet file. App labels, byte counts and activity can appear in local history and CSV exports. Keep labels generic. An app, shell or clipboard manager can retain credentials. Clear them when finished.
