const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const replay = require('../tools/replay');
const trace = readFileSync(require.resolve('../examples/studio.csv'), 'utf8');

test('transfer gain equals the other download’s cost', () => {
  const [desk, backup] = replay(trace, 100);
  assert.equal(desk.deltaMB, 2.5);
  assert.equal(backup.deltaMB, -2.5);
  assert.equal(desk.creditMB, 0);
});
test('no seeded credits in the replay', () => {
  const last = [
    trace.split('\n')[0],
    ...trace.trim().split('\n').slice(-4),
  ].join('\n');
  assert.equal(replay(last, 100)[0].boostSeconds, 0);
});
test('reject missing devices and conflicting requests', () => {
  assert.throws(() =>
    replay(trace.trim().split('\n').slice(0, -1).join('\n'), 100),
  );
  assert.throws(() => replay(trace.replace('75,false', '75,true'), 100));
});
