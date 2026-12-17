# Windows traffic · Experimental controls

SpareLane Desktop uses two Windows processes with separate responsibilities.

- **SpareLane.exe** is the standard-user notification area app. It starts the local download dashboard and opens it in your default browser. Close the tab to leave it running. Double-click the tray icon to reopen the dashboard. Right-click for the downloads folder, the optional traffic tool or **Exit SpareLane**. Exiting cancels incomplete files. There is no automatic login startup.
- **SpareLaneTraffic.exe** is a separate local tool that requests administrator access. It has no web endpoint. No app limit is applied when you simply open it. The dashboard has no privileged control channel.

## Monitor application traffic

1. Right-click the tray icon near the clock. Choose **Windows traffic (admin)**. Approve Windows elevation only for a trusted build on a PC you administer. If you decline, the download manager continues to work.
2. Open your app and start a transfer. Allow about five seconds for counters to start. The table groups established IPv4 TCP connections by executable name. It shows how many connections provided usable samples and how many were observed.
3. A dash means there is no sample. The tool uses IP Helper TCP extended data counters. It temporarily enables counters for connections where they were off and tries to disable those counters when closed. Endpoint tuples are used in memory for matching samples. The utility does not inspect payloads, store endpoints or log app names to the browser.

Receive and Send cover the most recent interval. Avg receive and Avg send use up to seven consecutive sampled intervals, weighted by time. These estimates cover observed connections. Short-lived connections, UDP, QUIC, IPv6 and loopback are excluded. The aggregate adapter chart can therefore differ. Browser tabs cannot be separated by executable. YouTube or other QUIC traffic might not appear in the table.

## Limit one app's outgoing traffic

Select an application, enter 1–1000 Mbps, and select **Limit selected app for 10 min**. A second confirmation states the target executable and limit. The rule matches all processes with that filename and can affect other users of the same PC. Avoid management tools, shared processes and anything essential to your network connection.

The app requests a temporary ActiveStore QoS policy through NetQos. A configured throttle is a request to Windows. Platform support, existing policies and network configuration can affect results. New connections may be needed. Verify against an ordinary upload to a destination you control. Compare the same workload before, during and after. Some Windows editions or environments may not support the operation.

**This control covers outbound traffic only.** It cannot impose a download ceiling on another application's remote server. Wallet scheduling and download limits apply to managed files and [opted-in app sessions](apps.md). The proxy connects outward as node.exe. There is no transparent whole-PC inbound shaper.

## Remove the limit

Click **Remove my limit** or close the traffic window. The utility attempts removal after ten minutes, independently of the dashboard. It only targets the unique rule created by that window. Close this window before uninstalling. If cleanup fails, retry in the window. After a crash, a rule can remain active until Windows restarts. ActiveStore rules do not survive a reboot.

## Build status and verification

The native programs were cross-compiled and packaged. Windows UAC, tray behavior, measurement accuracy, rule creation and removal need verification on a real Windows host. An administrator can review source under native before enabling the optional tool. Do not disable Windows protection to run an untrusted or unsigned executable.

## Microsoft references

- [TCP data counters](https://learn.microsoft.com/en-us/windows/win32/api/tcpestats/ns-tcpestats-tcp_estats_data_rod_v0)
- [Enabling TCP statistics](https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-setpertcpconnectionestats)
- [Windows QoS and traffic direction](https://learn.microsoft.com/en-us/windows-server/networking/technologies/qos/qos-policy-faq)
- [New-NetQosPolicy](https://learn.microsoft.com/en-us/powershell/module/netqos/new-netqospolicy)
