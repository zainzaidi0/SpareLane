// The browser and the gateway use the same credit ledger. Units are decimal.
(function (root) {
  'use strict';
  const EPS = 1e-8;

  // Max-min allocation with a protected share. A boost only affects the surplus.
  function allocate(capacity, demand, priority = -1) {
    const share = capacity / demand.length;
    const rates = demand.map((d) => Math.min(d, share));
    let pool = capacity - rates.reduce((a, b) => a + b, 0);
    if (priority >= 0) {
      const extra = Math.min(pool, demand[priority] - rates[priority]);
      rates[priority] += extra;
      pool -= extra;
    }
    while (pool > EPS) {
      const active = rates.map((r, i) => demand[i] - r > EPS);
      const count = active.filter(Boolean).length;
      if (!count) break;
      const part = pool / count;
      rates.forEach((rate, i) => {
        if (!active[i]) return;
        const extra = Math.min(part, demand[i] - rate);
        rates[i] += extra;
        pool -= extra;
      });
    }
    return rates;
  }

  // Credit only the part of a shortfall that others actually used.
  // Ordinary borrowing is free. Priority pays for ALL above-share traffic.
  function settle(
    capacity,
    rates,
    balances,
    seconds,
    priority = -1,
    cap = 500,
  ) {
    const share = capacity / rates.length;
    const unused = rates.map((r) => Math.max(0, share - r));
    const offered = unused.reduce((a, b) => a + b, 0);
    const used = rates.reduce((s, r) => s + Math.max(0, r - share), 0);
    const fraction = offered ? Math.min(1, used / offered) : 0;
    return balances.map((balance, i) => {
      const cost = i === priority ? Math.max(0, rates[i] - share) : 0;
      const next = balance + ((unused[i] * fraction - cost) * seconds) / 8;
      return Math.min(cap, Math.max(0, next));
    });
  }
  const api = { allocate, settle };
  if (typeof module !== 'undefined') module.exports = api;
  else root.SpareLane = api;
})(globalThis);
