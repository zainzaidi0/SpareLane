const test = require('node:test');
const assert = require('node:assert/strict');
const { schedule, verdict, run, consume } = require('../windows/run');
const { Readable } = require('node:stream');
test('desk has to earn a turn before priority is available', () => {
  assert.deepEqual(schedule(0, 0).limits, [0, 75, 75]);
  assert.deepEqual(schedule(1, 15).limits, [75, 75, 0]);
  assert.deepEqual(schedule(2, 0).limits, [75, 75, 0]);
  assert.deepEqual(schedule(2, 15).limits, [100, 50, 0]);
  assert.deepEqual(schedule(3, 15).limits, [75, 75, 0]);
});
test('paused reads account for only available bytes', () => {
  const s = new Readable({ read() {} });
  s.push(Buffer.alloc(47));
  assert.equal(consume(s, 25), 25);
  assert.equal(consume(s, 25), 22);
  assert.equal(consume(s, 25), 0);
  s.destroy();
});
test('no credit cannot be reported as a successful boost', () => {
  assert.match(verdict([{}, {}, { priorityMs: 0 }, {}]), /No boost/);
});
test(
  'local HTTP run reads payload, earns, redeems and restores',
  { timeout: 35000 },
  async () => {
    const rows = await run(false);
    assert.ok(rows.every((row) => row.bytes > 0));
    assert.ok(rows[0].wallet > 0);
    assert.ok(rows[2].wallet < rows[1].wallet);
    assert.ok(rows[2].priorityMs > 0 && rows[3].priorityMs === 0);
    assert.ok(rows[1].rates[0] < rows[2].rates[0]);
    assert.ok(rows[2].rates[0] > rows[3].rates[0]);
  },
);

test('one 15ms grant can cross multiple asynchronous 64 KiB reads', async () => {
  const { pacedReader } = require('../windows/run');
  const chunk = Buffer.alloc(65536);
  const source = new Readable({
    highWaterMark: 65536,
    read() {
      setImmediate(() => {
        if (!this.destroyed) this.push(chunk);
      });
    },
  });
  const meter = pacedReader(source);
  try {
    for (let i = 1; i <= 60; i++) {
      meter.grant(75, 15);
      for (let k = 0; k < 8; k++)
        await new Promise((resolve) => setImmediate(resolve));
      assert.equal(meter.bytes, 140625 * i);
    }
    meter.grant(0, 15);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(meter.bytes, 8437500);
  } finally {
    meter.close();
    assert.equal(source.listenerCount('readable'), 0);
    source.destroy();
  }
});
test('light profile keeps the same ratios and an earned-only boost', () => {
  assert.deepEqual(schedule(0, 0, 45).limits, [0, 22.5, 22.5]);
  assert.deepEqual(schedule(2, 0, 45).limits, [22.5, 22.5, 0]);
  assert.deepEqual(schedule(2, 4, 45).limits, [30, 15, 0]);
});
test('a 7.24 MB wallet ends a 100 Mbps boost at about 1.16 seconds', () => {
  const { exhausted } = require('../windows/run');
  assert.equal(exhausted(14375000, 1150, 150, 7.24), false);
  assert.equal(exhausted(14500000, 1160, 150, 7.24), true);
});
test('an underfilled earning window is identified, without blaming the PC', () => {
  const row = (phase, rates) => ({ phase, rates });
  const results = [
    row('Earn', [0, 62.2, 61.79]),
    row('Normal', [66.28, 75, 0]),
    {
      ...row('Boost', [100, 50, 0]),
      priorityMs: 1160,
      previous: 7.24,
      wallet: 0,
    },
    row('Restore', [75, 75, 0]),
  ];
  assert.match(verdict(results), /Earn \(123.99 Mbps\)/);
  assert.match(verdict(results), /ordinary rates differed/);
});
test('smaller internet profile has separate rates and needs real credit', () => {
  assert.deepEqual(schedule(0, 0, 60).limits, [0, 30, 30]);
  assert.deepEqual(schedule(2, 0, 60).limits, [30, 30, 0]);
  assert.deepEqual(schedule(2, 6, 60).limits, [40, 20, 0]);
});
