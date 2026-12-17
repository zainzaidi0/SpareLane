# Verification and field testing

[Overview](../README.md) · [Linux lab](linux.md)

| Check | Run | Evidence |
| --- | --- | --- |
| Allocation, ledger and replay | `npm test` | Fixed examples, error cases and 5,000 seeded random workloads |
| Download lab | Included in `npm test` | HTTP loopback transfers, wallet transitions and measured application reads |
| Gateway adapter | Included in `npm test` | Fake tc responses exercise command generation, accounting, cancellation and cleanup |
| Offline bundle | `npm run demo` | Creates one HTML file from the same UI and engine |
| Browser | `python tests/browser.py` | Exercises both HTML entry points, boost expiry, blocked requests, CSV, controls and responsive widths |
| Linux kernel | `sudo sh tests/kernel.sh` in a disposable VM | Temporary virtual interface, real class counters, priority commands and teardown |
| Physical network | Manual, below | Actual throughput and latency during contention |

Browser checks are optional. Use Python 3.10+ with Playwright installed in a virtual environment. Run `python -m pip install playwright`, `python -m playwright install chromium` and `node tools/build.js` first. The CHROMIUM environment variable can point at an existing compatible binary.

Push and pull-request checks run Node tests, the command planner, the comparison and the offline build. A maintainer can select **Actions → Checks → Run workflow** on a trusted branch to request the isolated kernel job. Review the selected commit before granting it privileged execution. Browser and physical link tests are separate.

## Field protocol

1. Use a dedicated wired lab with a reproducible bottleneck, one upstream file server and four clients. Note kernel, iproute2 and Node versions. Keep real users off this link.
2. Keep one client mostly idle while a second transfers enough to borrow. Record balances. Verify the aggregate traffic stays within the configured range over a long interval.
3. Start two competing downloads, a low-rate stream and a light background transfer. Hold demand stable. Capture at least 30 seconds with ordinary borrowing and repeat with a funded priority window.
4. Reverse the order in a second run. Repeat five times, preserving the same file sizes and offered demand. Record actual transferred bytes, transfer completion times and latency during load. Report the median and range.
5. Verify cancellation, depletion, timeout, normal exit and post-exit queue state. Recheck that a fully loaded link has no useful spare.
6. Report both the gain for the selected client and the cost to the competing client. A faster download paired with an unusable call is a poor outcome.

The simulator predicts a trade-off. Treat kernel and physical measurements as separate evidence. Please share anonymous reports, including negative results.

## Desktop verification

Run `npm test`. The desktop tests cover the API session check, transfer limits, credit persistence, isolation between practice and real state, URL and address validation, cancellation and a byte-for-byte loopback file transfer. The loopback test injects a local source without relaxing live link validation.

For Windows acceptance, launch Open-SpareLane.cmd as a standard user. Confirm that the adapter chart populates, practice does not modify real balances, a direct file saves to the expected folder, two overlapping transfers can show priority and a restart preserves history. Test cancellation and blocked URLs. Check that no URL or private path appears in exported daily totals. A successful simulator run does not validate Windows file handling or adapter counters.

## App checks

With system curl available, npm test also exercises real process pacing and restoration, overlapping sockets, credential rejection, restricted destinations, cleanup and wallet migration. For an optional full TLS exercise on Linux with OpenSSL, run node tests/https-lab.js. A temporary HTTPS source serves two 48 MB fixtures on loopback. The lab pins its own temporary certificate for curl and compares the downloaded bytes. It uses the normal scheduler, automatic priority and group balances. The test fixtures cannot be selected as destinations through the production API.

Read the [Windows checklist](release-0.5.0.md) before calling a preview a stable release.
