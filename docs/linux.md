# Linux gateway lab

[Overview](../README.md) · [Test matrix](testing.md) · [Policy](policy.md)

**Experimental. Start in a disposable Linux VM.** A traffic-control mistake can interrupt connectivity. Keep a separate console. Never use your SSH path, an office uplink, an existing managed queue or an interface you do not administer. Use a private lab without real customer traffic.

## What is controlled?

The gateway must already route traffic to your test clients. SpareLane operates on **egress from its LAN-facing interface**. At that point destination IPv4 addresses identify individual clients. The controller does not enable forwarding, configure NAT, change firewall rules, manage Wi-Fi, install services or listen on a port.

A download travels from the upstream network through the gateway, out of the shaped LAN interface and into the client. A laptop merely connected to the same Wi-Fi cannot enforce this policy for everyone.

Requirements include Linux, Node.js 22 or 24, iproute2 at `/usr/sbin/tc`, HTB, fq_codel, u32 filters, a trusted local terminal and network administration privileges. The interface must initially have a single **noqueue** root. An ordinary physical NIC often has mq or fq_codel. In that case the controller refuses to start. Do not delete the existing queue to get around this check. A lab veth is the recommended starting point.

## 1. Preview without privileges

```sh
node linux/cli.js linux/example.json
```

The planner prints commands only. The supplied addresses are documentation examples. It creates a root with handle `51ab:`, a shared client class, a separate default class, one HTB leaf and FQ-CoDel queue per client and a destination filter per IPv4 address. The [HTB manual](https://man7.org/linux/man-pages/man8/tc-htb.8.html) describes the rate, ceiling and borrowing priority.

| Setting | Accepted values |
| --- | --- |
| interface | Dedicated interface name, up to 15 characters, excluding lo |
| mbps | Integer 5–1000, slightly below the actual bottleneck |
| clients | 2–32 entries with unique names and unique IPv4 addresses |
| name | Starts with a letter, up to 24 ASCII letters, digits, underscores or hyphens |
| ip | Fixed IPv4 address as visible on this egress path |

**Important** — listed clients share about 95% of the configured link. Unmatched traffic, including IPv6 and management traffic, shares a hard 5% ceiling even when the rest is idle. With 100 Mbps and four registered clients, each base rate is 23.75 Mbps. The browser uses the full modeled link. Do not expect identical numbers.

## 2. Check the kernel in isolation

Review the repository first. Use a disposable VM with the required kernel modules and `unshare`. Run from the repository root with a trusted system Node installation. The network namespace test makes a temporary veth pair, generates local UDP traffic, checks a receiver class counter and lender credits, changes priority, cancels and checks cleanup. It requires no external endpoint.

```sh
sudo sh tests/kernel.sh
```

If user or network namespaces are unavailable, the script stops. It does not fall back to the host network. A successful run confirms plumbing on that kernel. It does not prove a throughput advantage under competition. The same test is available through the manual Checks workflow on GitHub.

## 3. Operate a dedicated lab interface

Use your own routed test topology with fixed client addresses. Run the controller only from a reviewed, trusted copy of the code and configuration. Ensure other users cannot modify that copy while it has privileges. The example below assumes a lab interface named sl-lan.

```sh
cp linux/example.json linux/lab.local.json
# Edit the copy to match the test interface and fixed client addresses.
tc -j qdisc show dev sl-lan
node linux/cli.js linux/lab.local.json
# Only after confirming the device, the plan and a single noqueue root
sudo node linux/cli.js linux/lab.local.json --apply sl-lan
```

The confirmation argument must match the configuration. The program refuses non-interactive apply. Use a second terminal to generate your own large lab file transfers. Keep Desk quiet while Backup borrows. Then start Desk and Backup together with two other devices below their shares.

| Console command | Result |
| --- | --- |
| `status` | Current Mbps, balance in MB and active flag |
| `boost Desk` | Request priority for Desk with at least 0.01 MB in its wallet |
| `cancel` | Restore ordinary borrowing now |
| `quit` | Remove the session queue and exit |

The controller starts with zero credit. Counters are sampled about once per second and on commands. Short intervals can show noisy rates. Priority changes the leaf from 2 to 0 while leaving the base rate intact. Only one window runs at a time. The program restores priority on cancellation, depletion or the first sample at or after 30 seconds. Kernel scheduling, buffering and traffic bursts can differ from the modeled allocation. Sample timing and system stalls affect the actual window. Credit balances exist only in RAM.

## 4. Recover and verify

Normal exit, Ctrl+C, termination signals and handled setup errors attempt to remove the root created by this session. Ownership checks compare the handle and queue type. Do not run concurrent controllers or replace the queue externally. A power failure, forced kill or stalled process can prevent cleanup. No external watchdog is installed.

```sh
tc -s qdisc show dev sl-lan
tc -s class show dev sl-lan
```

If the process has exited and you have verified the root is the abandoned SpareLane HTB tree with handle 51ab on your disposable lab device, remove only that tree. Check again for noqueue.

```sh
sudo tc qdisc del dev sl-lan root handle 51ab:
tc qdisc show dev sl-lan
```

If ownership is uncertain, discard the isolated VM or ask its administrator. Never delete a queue by guessing.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| No credit | One registered device must actually exceed its base share while another falls below it |
| All counters stay zero | Check traffic direction, IPv4, destination addresses and whether forwarding bypasses software shaping |
| Counters missing | Inspect `tc -j -s class show dev sl-lan`. Unsupported output fails closed by ending the session |
| Busy clients see no change | Check unused share, competing borrowers and whether the real bottleneck is upstream |
| Noqueue check fails | Use a fresh isolated veth pair |
| Unknown qdisc or filter | Verify the disposable VM has HTB, fq_codel and cls_u32 support |

An IP address is not a secure identity. Do not use this software for tenant isolation, accounting, billing or untrusted public hotspots.
