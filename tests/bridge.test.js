'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { once } = require('node:events');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const { Bridge, checkedHost, resolvePublic } = require('../desktop/bridge');
const Check = require('../desktop/check');
const { Session } = require('../desktop/session');
const host = 'files.example.org';
function session(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-test-'));
  const s = new Session(dir);
  t.after(() => {
    s.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return s;
}
async function connect(
  b,
  dest = host + ':443',
  authorization = b.auth.toString(),
) {
  const s = net.createConnection({ host: '127.0.0.1', port: b.port });
  s.setTimeout(8000, () => s.destroy());
  await once(s, 'connect');
  s.write(
    'CONNECT ' +
      dest +
      ' HTTP/1.1\r\nHost: ' +
      dest +
      '\r\nProxy-Authorization: ' +
      authorization +
      '\r\n\r\n',
  );
  const chunks = [];
  for await (const chunk of s) chunks.push(chunk);
  const output = Buffer.concat(chunks),
    pos = output.indexOf('\r\n\r\n');
  assert.ok(pos > 0);
  return {
    status: output.toString('ascii', 9, 12),
    data: output.subarray(pos + 4),
  };
}
test('restrict hostname, app label, port and DNS answers', async () => {
  assert.equal(checkedHost('FILES.example.org'), host);
  for (const h of [
    'localhost',
    'localhost.local',
    '127.0.0.1',
    '127.1',
    '::1',
    'abc.lan',
    host + '/foo',
    host + ':80',
    'user@' + host,
    'https://' + host,
    'a..org',
    '-bad.org',
  ])
    assert.throws(() => checkedHost(h));
  assert.throws(() => new Bridge('a\nb', host));
  for (const set of [
    [],
    ['127.0.0.1'],
    ['8.8.8.8', '10.0.0.1'],
    ['169.254.169.254'],
    ['::1'],
  ])
    await assert.rejects(resolvePublic(host, async () => set));
  assert.deepEqual(await resolvePublic(host, async () => ['8.8.8.8']), {
    host: '8.8.8.8',
    port: 443,
    family: 4,
  });
});
test('unauthorized clients and other destinations never reach DNS', async (t) => {
  let calls = 0;
  const b = new Bridge('Client', host, async () => {
    calls++;
    throw Error();
  });
  t.after(() => b.stop());
  b.start();
  await once(b.server, 'listening');
  assert.equal(b.server.address().address, '127.0.0.1');
  assert.equal((await connect(b, undefined, 'Basic invalid')).status, '407');
  assert.equal((await connect(b, host + ':80')).status, '403');
  assert.equal((await connect(b, 'other.example.org:443')).status, '403');
  assert.equal(calls, 0);
  assert.equal((await connect(b)).status, '502');
  assert.equal(calls, 1);
  assert.equal((await fetch('http://127.0.0.1:' + b.port)).status, 405);
});
test(
  'two sockets share one ceiling and the real scheduler credits the other groups',
  { timeout: 12000 },
  async (t) => {
    const s = session(t);
    const payload = Buffer.alloc(500000, 123);
    const source = net.createServer((sock) => sock.end(payload));
    source.listen(0, '127.0.0.1');
    await once(source, 'listening');
    t.after(() => source.close());
    s.action({ type: 'cap', value: 6 });
    s.action({ type: 'limit', lane: 0, value: 5 });
    s.action({ type: 'connectApp', label: 'Client', host, lane: 0 });
    const b = s.jobs[0];
    await once(b.server, 'listening');
    b.resolve = async () => ({
      host: '127.0.0.1',
      port: source.address().port,
    });
    assert.deepEqual(s.allocation(), [0, 0, 0]);
    const tm = setInterval(() => s.tick(), 20);
    t.after(() => clearInterval(tm));
    const before = performance.now();
    const result = await Promise.all([connect(b), connect(b)]);
    const seconds = (performance.now() - before) / 1000;
    assert.ok(seconds > 1.48 && seconds < 5, seconds);
    assert.equal(b.bytes, 1000000);
    for (const r of result) {
      assert.equal(r.status, '200');
      assert.deepEqual(r.data, payload);
    }
    assert.ok(s.saved.wallet[1] > 0);
    assert.equal(s.saved.wallet[1], s.saved.wallet[2]);
    s.action({ type: 'cancel', lane: 0 });
    assert.equal(s.jobs[0], null);
    assert.equal(b.server.listening, false);
    assert.equal(s.saved.history[0].bytes, 1000000);
    const disk = fs.readFileSync(s.file, 'utf8');
    assert.ok(!disk.includes(host) && !disk.includes(b.password));
  },
);
test('exclusive group slot, idle timeout and upgrade preserve 0.4 balances', async (t) => {
  const first = session(t);
  const legacy = { ...first.saved, cap: 6, wallet: [17.25, 0, 31.75] };
  delete legacy.format;
  fs.writeFileSync(first.file, JSON.stringify(legacy));
  const s = new Session(first.dir);
  assert.deepEqual(JSON.parse(fs.readFileSync(first.file + '.v04')), legacy);
  s.action({ type: 'connectApp', lane: 2, label: 'App 1', host });
  const b = s.jobs[2];
  await once(b.server, 'listening');
  assert.throws(() =>
    s.action({ type: 'add', lane: 2, url: 'https://example.org/a' }),
  );
  assert.throws(() => s.action({ type: 'check', value: 'local' }));
  assert.throws(() => s.action({ type: 'practice' }));
  b.until = 0;
  s.tick();
  assert.equal(s.jobs[2], null);
  assert.equal(b.server.listening, false);
  assert.deepEqual(s.saved.wallet, legacy.wallet);
  assert.equal(s.saved.cap, 6);
  s.close();
});
test('check cancellation closes its listener and keeps unrelated jobs out', async (t) => {
  const s = session(t);
  assert.throws(() => s.action({ type: 'check', value: 'custom' }));
  s.action({ type: 'check', value: 'local' });
  assert.throws(() => s.action({ type: 'check', value: 'local' }));
  assert.throws(() => s.action({ type: 'practice' }));
  await wait(150);
  s.action({ type: 'stopCheck' });
  assert.equal(s.check.status, 'Stopped');
  assert.equal(s.check.bridge.server.listening, false);
  assert.equal(s.check.source.listening, false);
  assert.deepEqual(s.saved.days, {});
});
test(
  'external curl experiences a lower cap and recovers over loopback',
  { timeout: 30000 },
  async (t) => {
    const c = new Check();
    t.after(() => c.stop());
    await c.run();
    assert.equal(c.status, 'Complete');
    assert.deepEqual(
      c.results.map((x) => x.limit),
      [10, 5, 10],
    );
    for (const r of c.results)
      assert.ok(Math.abs(r.mbps / r.limit - 1) < 0.18, JSON.stringify(r));
    assert.equal(c.bridge.server.listening, false);
    assert.equal(c.source.listening, false);
  },
);
