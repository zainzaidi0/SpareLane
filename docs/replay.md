# Compare a workload offline

[Overview](../README.md) · [Accounting rules](policy.md)

Use replay to answer a specific question, such as how much a backup would give up if an editor received priority. No elevated permissions or equipment are required.

```sh
node tools/replay.js examples/studio.csv 100
```

The last argument is the shared capacity in Mbps. The [example](../examples/studio.csv) covers three seconds. For the first two seconds Desk lends 20 Mbps and earns 5 MB. In the third second it claims priority. Desk gains 2.5 MB and Backup gives up 2.5 MB relative to equal borrowing.

## Bring a trace

Export a session from the dashboard or create a UTF-8 file with the following header. Save it as `trial.csv`.

```csv
second,device,demand_mbps,priority
1,Desk,5,false
1,Backup,100,false
2,Desk,90,true
2,Backup,80,false
```

Use one row per device per second. Use consecutive integer seconds in order, a constant set of 2–128 devices and a nonnegative Mbps demand. The priority column accepts lowercase true or false. Mark at most one device per second. Use a short anonymous label starting with a letter or number and containing only letters, digits, spaces, hyphens or underscores. No quoted fields or commas in names. Extra columns from the simulator are ignored.

```sh
node tools/replay.js trial.csv 100
node tools/replay.js trial.csv 150
```

The two-device example has no competing borrowers. Its delta should be zero. Try the included four-device trace for a visible transfer.

| Output | Meaning |
| --- | --- |
| fixedMB | MB delivered with a rigid per-device limit |
| fairMB | MB with equal borrowing |
| walletMB | MB with priority when eligible |
| boostSeconds | Seconds when a request changed allocation |
| deltaMB | Wallet MB minus fair MB |
| creditMB | Final credit balance |

Replay starts each wallet at **zero**. Each true row requests one second independently. Replay skips requests with no gain or no balance. It does not enforce the interactive timer across repeated requests. The dashboard starts with sample balances, bills an active window even if competition disappears and exports only the most recent 3,600 simulated seconds. These differences can produce different totals.

Demand means what a client would try to consume if unconstrained. Measured throughput from an already limited network understates true demand. Treat that input as a lower-bound scenario. The trace holds demand fixed across policies, so it cannot predict when a real transfer would finish or how a TCP sender would adapt.
