// Replay a simulator export or a simple demand trace without network access.
'use strict';
const { readFileSync } = require('node:fs');
const { allocate, settle } = require('../engine');

function replay(text, mbps) {
  if (!Number.isInteger(mbps) || mbps < 1 || mbps > 10000)
    throw Error('Provide link Mbps as an integer from 1 to 10000.');
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const cols = header.split(',');
  if (
    !['second', 'device', 'demand_mbps', 'priority'].every((k) =>
      cols.includes(k),
    )
  )
    throw Error('Missing trace columns.');
  const frames = new Map();
  lines.forEach((line, i) => {
    const cells = line.split(',');
    const get = (name) => cells[cols.indexOf(name)];
    const time = Number(get('second'));
    const name = get('device');
    const want = Number(get('demand_mbps'));
    const priority = get('priority');
    if (
      cells.length !== cols.length ||
      !Number.isSafeInteger(time) ||
      time < 0 ||
      !/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,39}$/.test(name) ||
      !get('demand_mbps').trim() ||
      !Number.isFinite(want) ||
      want < 0 ||
      !['true', 'false'].includes(priority)
    )
      throw Error('Invalid trace row ' + (i + 2));
    if (!frames.has(time)) frames.set(time, new Map());
    const frame = frames.get(time);
    if (frame.has(name)) throw Error('Duplicate device at second ' + time);
    frame.set(name, { want, priority: priority === 'true' });
  });
  if (!frames.size) throw Error('Empty trace.');
  const names = [...frames.values().next().value.keys()];
  if (names.length < 2 || names.length > 128)
    throw Error('Expected 2 to 128 devices.');
  const results = names.map((device) => ({
    device,
    fixedMB: 0,
    fairMB: 0,
    walletMB: 0,
    boostSeconds: 0,
  }));
  let balances = names.map(() => 0);
  let expected = frames.keys().next().value;
  for (const [second, frame] of frames) {
    if (
      second !== expected++ ||
      frame.size !== names.length ||
      names.some((n) => !frame.has(n))
    )
      throw Error(
        'Expected consecutive seconds and the same devices at second ' + second,
      );
    const requests = names.map((n) => frame.get(n).priority);
    if (requests.filter(Boolean).length > 1)
      throw Error('Only one request per second.');
    const wants = names.map((n) => frame.get(n).want);
    const fair = allocate(mbps, wants);
    const requested = requests.indexOf(true);
    const candidate = allocate(mbps, wants, requested);
    const id =
      requested >= 0 &&
      balances[requested] > 1e-8 &&
      candidate[requested] > fair[requested] + 1e-8
        ? requested
        : -1;
    const wallet = id < 0 ? fair : candidate;
    results.forEach((result, i) => {
      result.fixedMB += Math.min(mbps / names.length, wants[i]) / 8;
      result.fairMB += fair[i] / 8;
      result.walletMB += wallet[i] / 8;
      if (i === id) result.boostSeconds++;
    });
    balances = settle(mbps, wallet, balances, 1, id);
  }
  return results.map((r, i) => ({
    ...r,
    deltaMB: r.walletMB - r.fairMB,
    creditMB: balances[i],
  }));
}
module.exports = replay;
if (require.main === module) {
  try {
    const [, , file, cap] = process.argv;
    if (!file) throw Error('Usage: node tools/replay.js TRACE.csv LINK_MBPS');
    const results = replay(readFileSync(file, 'utf8'), Number(cap));
    console.table(
      results.map((r) =>
        Object.fromEntries(
          Object.entries(r).map(([k, v]) => [
            k,
            typeof v === 'number' ? +v.toFixed(3) : v,
          ]),
        ),
      ),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
