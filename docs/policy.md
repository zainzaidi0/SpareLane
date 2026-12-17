# How SpareLane decides who goes first

[Overview](../README.md) · [Replay](replay.md) · [Linux](linux.md)

## One-second model

A device has an equal base share even when its remaining credit is zero. A wallet is measured in decimal megabytes. A positive balance lets a device request first access to spare bandwidth. A priority window lasts up to 30 seconds in the dashboard and Linux controller. Only one device can have priority at a time.

1. Divide link capacity by the number of registered devices.
2. Give each device the smaller of its demand and its share.
3. If a priority device exists, give it as much of the remainder as it wants.
4. Divide any remainder equally among devices with unmet demand. Repeat until all demand is met or the link is full.
5. Settle credits against delivered rates. The simulator uses computed rates. Linux uses byte-counter differences.

The model never allocates more than requested. It uses all available capacity whenever aggregate demand reaches the link speed. A quiet registered device still counts toward the denominator. This policy assumes one honest identity per participant.

## Ledger

For each interval of duration T seconds, let S be the equal share in Mbps and R[i] the delivered rate.

```text
unused[i] = max(0, S - R[i])
extra[i]  = max(0, R[i] - S)
fraction  = min(1, sum(extra) / sum(unused))   # zero when no unused capacity
earned[i] = unused[i] * fraction * T / 8
spent[i]  = extra[i] * T / 8                  # priority device only
balance   = clamp(previous + earned - spent, 0, 500)
```

For a 90 Mbps link with rates 10, 0 and 40, two devices leave 20 and 30 Mbps. Only 10 Mbps is borrowed. Over eight seconds the first two receive 4 MB and 6 MB of credit. The third pays nothing under ordinary sharing.

**Why charge all above-share traffic?** A gateway can observe bytes delivered. It cannot directly observe what would have been delivered under a different scheduler. Charging the measured excess gives a reproducible rule. A 20 Mbps improvement can therefore cost 40 Mbps worth of credits. Cancel early if demand falls. A boost can cost credits even if competition disappears.

**Why allow free borrowing?** Otherwise a fresh network with zero balances could leave bandwidth idle. Credits influence ordering. They are neither money nor a conserved supply. Credit creation is bounded by measured borrowing and the per-device cap. Session resets erase balances.

## Reproduce an earn-and-spend cycle in the browser

1. Choose 100 Mbps and Studio. Pause. Set Edit desk to 5, Backup to 95, Video call and Phone to 25 each.
2. Run for ten simulated seconds. Desk earns 2.5 MB per second. The initial wallet is seeded for exploration, so compare the change.
3. Return to 85, 75, 4 and 6. Boost Desk. It receives 65 Mbps and spends 5 MB per second.
4. Raise all demands to at least 25. No spare remains. End priority or let the timer expire.

Changing presets, link speed or pressing Reset starts a new example and clears the export buffer. Selecting a different wallet is disabled during priority. The graph opens with 60 synthetic points for visual context. The pre-roll never changes credits. Pausing freezes simulated time. Browser timer throttling can make wall time diverge. The 100 MB estimate assumes sustained speeds and ignores overhead.

## Boundaries

- A one-second accounting tick can overrun the last fraction of a balance. The ledger clamps at zero. It is unsuitable for billing.
- Idle registered devices can accrue credit while others borrow. Extra identities would distort the allocation. Use trusted device lists and stable leases.
- If all devices are busy, priority has no spare capacity to redistribute. A permanently congested connection needs a different remedy.
- Throughput alone does not measure latency or call quality. Congestion elsewhere, Wi-Fi airtime and application limits can hide gains.
- A device can repeatedly request priority if it keeps earning. There is no social fairness guarantee. Compare repeated sessions before adopting a policy.
