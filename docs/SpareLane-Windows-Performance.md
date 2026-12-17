# SpareLane 0.5.0 · Windows field report

**17 December 2026 · One Windows 10 PC · Wired broadband · One recorded Auto Boost**

Focus averaged **3.99 Mbps for 24.96 seconds** during priority. Its last ordinary sample was **3.00 Mbps**. That is a **33.13% increase in the selected download’s rate** for this comparison. Both downloads shared the same 6 Mbps budget. The competing download gave up part of its share.

This run demonstrates how the scheduler redistributes capacity. It does not establish a 33% reduction in completion time or an increase in the subscriber’s internet speed.

## What ran

The desktop manager downloaded a 25 MB HTTPS file in Focus. An external curl process used the Backup group’s authenticated loopback proxy. Media was idle. The groups had a 2 Mbps base each, automatic group limits and a 6 Mbps combined cap. Auto Boost was enabled for Focus.

| Stage | Focus | Backup | What the evidence shows |
| --- | ---: | ---: | --- |
| Ordinary sharing | 3.00 Mbps | 3.00 Mbps target | Last Focus sample before priority. The export has no corresponding Backup sample. |
| Priority | 3.99 Mbps mean | 2.00 Mbps snapshot | The dashboard simultaneously showed 4 Mbps for Focus and 2 Mbps for Backup. |
| After completion | No sample | No comparable sample | The dashboard returned to ordinary sharing. Focus had already finished. |

The two columns use different observation windows. Only the simultaneous dashboard readings can be added to check the combined rate. The 3.00 Mbps ordinary value for Backup is the scheduler target.

### One priority window

| Quantity | Recorded value |
| --- | ---: |
| Focus before priority, last sample | 2.999987 Mbps |
| Focus during priority, mean | 3.993928 Mbps |
| Duration | 24.961865 s |
| Data received during priority | 12,461,988 bytes |
| Credits spent | 6.221522 MB |
| End reason | Demand changed |
| File outcome | Saved, 25,000,000 bytes |
| Active time for the whole file | 42.726673 s |
| Mean over the whole file | 4.680917 Mbps |

The boost ended within one millisecond of the file being saved. The wallet still held credits and the 30-second timer had time left. The blank post-boost rate is expected. There was no remaining Focus transfer to measure. The whole-file average includes time before the competing transfer was active.

## What the credits bought

SpareLane charges for **all bytes above the 2 Mbps base during priority**. Some of that spare capacity was already available during ordinary sharing.

- **Rate check.** 12.461988 MB × 8 ÷ 24.961865 s = 3.993928 Mbps to six decimal places.
- **Credit check.** 12.461988 MB − (2 Mbps × 24.961865 s ÷ 8) = 6.221522 MB after rounding. All four debit entries add up to this amount.
- **Estimated additional data.** If the last ordinary rate had held for the same 24.96 seconds, Focus would have received about 9.36 MB. It received 12.46 MB, a difference of about **3.10 MB**. This is an estimate based on a constant baseline, without a matched control run.

Focus entered priority with 23.143082 MB. Spending 6.221522 MB left 16.921560 MB. After the file finished, Focus earned another 0.965494 MB while idle. Its closing balance was 17.887054 MB. That explains why the screen showed a **5.26 MB net decrease** when using unrounded amounts, or **5.25 MB** when subtracting the two rounded display values.

## Wallet reconciliation

The detailed ledger contains 22 aggregated entries across an earlier proxy transfer and the competing-download test. This table covers that interval. It excludes earlier activity already carried in the opening balances. Values use decimal MB.

| Group | Opening¹ | Earned | Spent | Closing |
| --- | ---: | ---: | ---: | ---: |
| Focus | 19.868744 | 4.239832 | 6.221522 | 17.887054 |
| Backup | 0.000009 | 3.885421 | 0 | 3.885428 |
| Media | 41.544097 | 14.894659 | 0 | 56.438756 |
| **Total** | **61.412850** | **23.019912** | **6.221522** | **78.211238** |

¹ Opening balances are inferred from the first entry per group. Each successive balance agrees with its preceding balance plus the exported change within 0.000001 MB. The 0.000002 MB difference in the aggregate roll-forward is consistent with independent six-decimal rounding.

The full-day usage export shows **91.95 MB earned − 13.74 MB spent = 78.21 MB**. The three final ledger balances sum to **78.211238 MB**, which also rounds to 78.21 MB. Rounding each group first gives 17.89 + 3.89 + 56.44 = 78.22 MB. Rounding explains the 0.01 MB display difference.

## Why the file list and the daily total differ

The daily counter recorded **170,048,813 bytes**. Four saved file rows account for 150,000,000 bytes. The remaining 20,048,813 bytes agree with the open Backup proxy session showing 20.05 MB on screen. The dashboard showed zero active connections and the proxy was still ready to accept a new connection. The manager records a proxy history row when the session closes. This attribution is consistent with the screenshot and code. The supplied history contains no closed proxy row to confirm the exact byte count independently.

Three earlier file rows have no active time or mean rate. Only the latest file has both fields. Its reported rate agrees with the byte count and active time. The two 25 MB rows have matching recorded SHA-256 values, as do the two 50 MB rows. The file contents were unavailable for independent hashing.

## Separate checks on the same PC

The diagnostic performs three 3 MB transfers, each in a fresh curl process. These checks use a separate budget and leave the group wallets unchanged.

| Path | 10 Mbps cap | 5 Mbps cap | 10 Mbps cap restored |
| --- | ---: | ---: | ---: |
| Local loopback | 9.94 Mbps | 4.99 Mbps | 10.01 Mbps |
| Cloudflare HTTPS | 7.23 Mbps | 4.75 Mbps | 8.90 Mbps |

These values include connection time. The caps are ceilings. The internet run shows more variability than loopback. Only traffic explicitly routed through SpareLane participates in these controls.

## How to repeat the measurement

1. Use two trusted large HTTPS downloads on a connection faster than the shared cap. Pick 6 Mbps, set group limits to Auto and leave Media idle.
2. Start Backup alone through its app proxy until Focus has at least 5 MB of credit. For a full 30-second priority window at 4 Mbps, allow at least 7.5 MB plus a margin.
3. Enable Auto Boost for Focus. Start a managed Focus file. For a measurable after-period, use files large enough that **both** remain busy for at least five seconds after priority expires.
4. Close the proxy session after both transfers finish. Restore any client-specific proxy settings first. Export daily usage, boosts, wallet activity and file history from History.
5. For a benchmark, repeat matched runs with Auto Boost off and on, alternate the order, and compare completion times for both files. Report the median and range. Compare the cost to Backup with the gain for Focus.

**Evidence and scope.** The results come from user-supplied Windows screenshots, two daily usage snapshots, a boost record, a 22-entry wallet export and four file-history records. Source behavior was checked against version 0.5.0. This report omits raw logs, individual filenames, network addresses and credentials.
