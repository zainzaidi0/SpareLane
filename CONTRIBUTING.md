# Contributing to SpareLane

Start by opening the simulator. If a sharing decision feels wrong, give us the demand values and the result you expected. A tiny CSV that reproduces the problem is particularly helpful.

- **Policy changes** should include a worked example, an invariant test, and the cost to the competing user.
- **Gateway changes** need a dry-run example, a failure test and a cleanup path. Keep privileged operations outside the web UI.
- **UI changes** should work at 320 px and with a keyboard. Keep all runtime assets local.

Use Node.js 22 or 24. Run `npm test`, `npm run plan`, `node tools/compare.js` and `npm run demo`. See the [test guide](docs/testing.md) for optional browser and Linux checks. Do not commit dist, private configurations, real traffic logs or credentials.

A good pull request states the problem, shows a small before/after example, names checks actually run and mentions hardware limitations. Keep the scope small enough to review. Be respectful of contributors and maintainers.

Questions worth exploring include whether unused priority should expire, whether per-device allocation penalizes shared machines and whether shorter sampling intervals improve the fairness of small balances.
