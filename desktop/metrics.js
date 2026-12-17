'use strict';
const { randomUUID } = require('node:crypto');
const { validate } = require('./transfer');
const names = ['Focus', 'Backup', 'Media'];
const extras = () => ({ automatic: -1, queue: [], ledger: [], boosts: [] });
function schedule(data, lane, url, at) {
  const link = validate(url);
  if (link.search || link.hash || link.href.length > 2048)
    throw Error(
      'Schedules accept public links without a query or fragment. Use Start now for temporary links.',
    );
  if (
    !Number.isSafeInteger(at) ||
    at <= Date.now() ||
    at > Date.now() + 366 * 86400000
  )
    throw Error('Choose a future time within a year.');
  if (data.queue.length >= 20) throw Error('The schedule holds 20 files.');
  data.queue.push({ id: randomUUID(), lane, url: link.href, at });
  data.queue.sort((a, b) => a.at - b.at);
}
function record(d, i, delta, when, job) {
  if (Math.abs(delta) < 1e-10) return;
  const last = d.ledger.slice(0, 3).find((e) => e.lane === names[i]);
  if (
    last &&
    last.file === job &&
    Math.sign(last.delta) === Math.sign(delta) &&
    when - last.start < 10000 &&
    when >= last.end &&
    when - last.end < 1600
  ) {
    last.delta += delta;
    last.balance = d.wallet[i];
    last.end = when;
  } else {
    d.ledger.unshift({
      start: when,
      end: when,
      lane: names[i],
      file: job,
      delta,
      balance: d.wallet[i],
    });
    d.ledger.length = Math.min(d.ledger.length, 1500);
  }
}
function months(days) {
  const out = {};
  for (const [date, d] of Object.entries(days)) {
    const key = date.slice(0, 7);
    const m = (out[key] ??= { bytes: 0, earned: 0, spent: 0, activeDays: 0 });
    m.activeDays++;
    for (const field of ['earned', 'spent', 'bytes']) m[field] += d[field];
  }
  return out;
}
module.exports = { extras, record, schedule, months };
