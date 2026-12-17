'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Session } = require('../desktop/session');
const { months, record } = require('../desktop/metrics');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sl4-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return new Session(root, () => ({
    state: 'Waiting',
    bytes: 0,
    start() {
      this.state = 'Running';
    },
  }));
}
test('legacy 0.3 wallet is backed up and balances are preserved', (t) => {
  const old = fixture(t);
  const v = {
    cap: 6,
    limits: [0, 0, 0],
    wallet: [12.25, 0, 31.50],
    history: [],
    days: {},
  };
  fs.writeFileSync(old.file, JSON.stringify(v));
  const upgraded = new Session(old.dir);
  assert.deepEqual(upgraded.saved.wallet, v.wallet);
  assert.equal(upgraded.saved.automatic, -1);
  assert.deepEqual(JSON.parse(fs.readFileSync(old.file + '.v03')), v);
});
test('schedule is durable, redacts paths in the UI and starts once when free', (t) => {
  const s = fixture(t);
  s.action({
    type: 'schedule',
    lane: 0,
    url: 'https://example.org/a.zip',
    at: Date.now() + 90000,
  });
  assert.equal(s.view().queue[0].host, 'example.org');
  assert.ok(!JSON.stringify(s.view()).includes('a.zip'));
  assert.equal(new Session(s.dir).saved.queue.length, 1);
  s.due(10);
  assert.equal(s.jobs[0], null);
  s.saved.queue[0].at = Date.now() - 1;
  s.jobs[0] = { state: 'Paused' };
  s.due(1500);
  assert.equal(s.saved.queue.length, 1);
  s.jobs[0] = null;
  s.due(3000);
  assert.equal(s.jobs[0].state, 'Running');
  assert.equal(new Session(s.dir).saved.queue.length, 0);
});
test('schedule rejects query strings, past dates and non-public URLs, supports removal', (t) => {
  const s = fixture(t);
  const params = {
    type: 'schedule',
    lane: 1,
    url: 'https://example.org/file',
    at: Date.now() + 60000,
  };
  for (const patch of [
    { url: params.url + '?token=fake' },
    { at: 0 },
    { url: 'https://127.0.0.1/x' },
  ])
    assert.throws(() => s.action({ ...params, ...patch }));
  s.action(params);
  s.action({ type: 'unschedule', value: s.saved.queue[0].id });
  assert.deepEqual(s.saved.queue, []);
});
test('month boundaries, net wallet changes and ten-second aggregation', () => {
  const days = {
    '2026-01-31': { bytes: 2, earned: 1, spent: 0 },
    '2026-02-01': { bytes: 4, earned: 2, spent: 1 },
    '2026-02-02': { bytes: 2, earned: 1, spent: 1 },
  };
  assert.deepEqual(months(days)['2026-02'], {
    bytes: 6,
    earned: 3,
    spent: 2,
    activeDays: 2,
  });
  const d = { ledger: [], wallet: [12, 0, 0] };
  record(d, 0, 1, 1000, 'A');
  record(d, 0, 2, 1800, 'A');
  record(d, 0, -1, 2200, 'A');
  assert.deepEqual(
    d.ledger.map((e) => e.delta),
    [-1, 3],
  );
});
test('auto waits for eligible demand, records before/during/after and respects cooldown', (t) => {
  const s = fixture(t);
  s.action({ type: 'practice' });
  s.action({ type: 'automatic', value: 0 });
  const start = (s.last = s.sampled = 1000);
  for (let i = 1; i <= 50; i++) s.tick(start + 50 * i);
  assert.equal(s.priority, 0);
  assert.equal(s.current.mode, 'Auto');
  for (let i = 51; i <= 70; i++) s.tick(start + 50 * i);
  s.end(start + 3500, 'Stopped');
  for (let i = 71; i <= 160; i++) s.tick(start + 50 * i);
  assert.equal(s.priority, -1);
  const b = s.data.boosts[0];
  assert.ok(Math.abs(b.before - 30) < 0.02);
  assert.ok(Math.abs(b.rate - 40) < 0.02);
  assert.ok(Math.abs(b.after - 30) < 0.02);
  assert.ok(Math.abs(b.spent - 2.5) < 0.02);
  assert.equal(s.saved.boosts.length, 0);
});
test('auto stays off below its minimum and when disabled', (t) => {
  const s = fixture(t);
  s.action({ type: 'practice' });
  s.data.wallet[0] = 4;
  s.data.automatic = 0;
  const start = (s.last = s.sampled = 1000);
  for (let k = 1; k <= 80; k++) s.tick(start + k * 50);
  assert.equal(s.priority, -1);
  s.data.wallet[0] = 120;
  s.data.automatic = -1;
  for (let k = 81; k <= 160; k++) s.tick(start + k * 50);
  assert.equal(s.priority, -1);
});
