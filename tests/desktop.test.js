'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { setTimeout: sleep } = require('node:timers/promises');
const handler = require('../desktop/server');
const { Session } = require('../desktop/session');
const {
  validate,
  safeName,
  publicIP,
  Transfer,
} = require('../desktop/transfer');
const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
test('only public HTTPS file links and public IPv4 destinations', () => {
  for (const u of [
    'file:///foo',
    'http://example.org',
    'https://127.0.0.1',
    'https://x:y@example.org',
    'https://example.org:8765',
    'https://[::1]/',
    'https://router.local/',
  ])
    assert.throws(() => validate(u));
  for (const ip of [
    '100.64.0.2',
    '10.0.0.3',
    '127.0.0.1',
    '192.168.2.10',
    '172.20.0.1',
    '169.254.1.4',
    '::1',
  ])
    assert.equal(publicIP(ip), false);
  assert.ok(publicIP('1.1.1.1'));
  assert.match(
    safeName(validate('https://example.org/a%2Fb.cmd?demo')),
    /^SL-[\w-]+\.download$/,
  );
});
test('practice is isolated, controlled and restarts with the saved wallet', (t) => {
  const dir = tmp(t);
  const s = new Session(dir);
  s.action({ type: 'cap', value: 93 });
  s.action({ type: 'practice' });
  s.action({ type: 'boost', lane: 0 });
  assert.deepEqual(s.allocation(), [40, 20, 0]);
  s.action({ type: 'boost', lane: 0 });
  assert.deepEqual(s.allocation(), [30, 30, 0]);
  s.action({ type: 'pause', lane: 1 });
  assert.deepEqual(s.allocation(), [60, 0, 0]);
  s.action({ type: 'practice' });
  s.close();
  const next = new Session(dir);
  assert.equal(next.saved.cap, 93);
  assert.deepEqual(next.saved.wallet, [0, 0, 0]);
  assert.deepEqual(next.saved.days, {});
});
test('config checks, custom limits, credit earning and expiry', (t) => {
  const dir = tmp(t);
  const s = new Session(dir);
  assert.throws(() => s.action({ type: 'cap', value: 0 }));
  assert.throws(() => s.action({ type: 'limit', lane: 0, value: 1.2 }));
  s.jobs[1] = { state: 'Running', bytes: 7500000 };
  s.sample(s.sampled + 1000);
  assert.ok(Math.abs(s.saved.wallet[0] - 2.5) < 1e-9);
  assert.equal(s.saved.wallet[1], 0);
  assert.ok(Math.abs(s.saved.wallet[2] - 2.5) < 1e-9);
  s.jobs[0] = { state: 'Running', bytes: 0 };
  s.action({ type: 'limit', lane: 0, value: 35 });
  s.action({ type: 'boost', lane: 0 });
  assert.deepEqual(s.allocation(), [35, 25, 0]);
  s.sample(s.until + 1);
  assert.equal(s.priority, -1);
  s.save();
  assert.deepEqual(new Session(dir).saved.wallet, s.saved.wallet);
});
test(
  'loopback transfer pauses, resumes, saves exact bytes and persists history without source URL',
  { timeout: 10000 },
  async (t) => {
    const dir = tmp(t);
    const payload = Buffer.alloc(3000000, 97);
    const source = http.createServer((req, res) =>
      res.writeHead(200, { 'Content-Length': payload.length }).end(payload),
    );
    source.listen(0, '127.0.0.1');
    await once(source, 'listening');
    t.after(() => {
      source.closeAllConnections();
      source.close();
    });
    const connect = () =>
      new Promise((resolve, reject) =>
        http
          .get('http://127.0.0.1:' + source.address().port, resolve)
          .on('error', reject),
      );
    const s = new Session(
      dir,
      (url, folder) => new Transfer(url, folder, connect),
    );
    s.action({
      type: 'add',
      lane: 1,
      url: 'https://example.org/report.pdf?secret=abc',
    });
    const job = s.jobs[1];
    for (let i = 0; i < 100 && job.state === 'Connecting'; i++) await sleep(10);
    assert.equal(job.state, 'Running');
    s.action({ type: 'pause', lane: 1 });
    await sleep(30);
    s.tick();
    assert.equal(job.bytes, 0);
    s.action({ type: 'pause', lane: 1 });
    for (let i = 0; i < 400 && s.jobs[1]; i++) {
      await sleep(10);
      s.tick();
    }
    assert.equal(job.state, 'Saved');
    assert.deepEqual(fs.readFileSync(job.file), payload);
    s.close();
    assert.ok(!fs.readFileSync(s.file, 'utf8').includes('secret'));
    const next = new Session(dir);
    assert.equal(next.saved.history[0].bytes, payload.length);
    assert.equal(next.saved.history[0].sha256.length, 64);
    assert.ok(next.saved.wallet[0] > 0);
  },
);
test('a cancelled download removes partial data', async (t) => {
  const { PassThrough } = require('node:stream');
  const source = new PassThrough();
  source.headers = {};
  const file = new Transfer(
    'https://example.org/abc.zip',
    tmp(t),
    async () => source,
  );
  await file.start();
  source.write(Buffer.alloc(20));
  file.grant(60, 20);
  file.stop();
  assert.equal(file.state, 'Cancelled');
  assert.ok(!fs.existsSync(file.part) && !fs.existsSync(file.file));
});
test('API requires local origin and a matching session token', async (t) => {
  const s = new Session(tmp(t));
  const server = http.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  server.on('request', handler(s, { read: () => null }, 'test-key', origin));
  const headers = {
    'X-SpareLane': 'test-key',
    'Content-Type': 'application/json',
    origin,
  };
  assert.equal((await fetch(origin + '/state')).status, 403);
  assert.equal((await fetch(origin + '/state', { headers })).status, 200);
  const body = JSON.stringify({ type: 'cap', value: 100 });
  assert.equal(
    (
      await fetch(origin + '/action', {
        method: 'POST',
        headers: { ...headers, origin: 'https://example.org' },
        body,
      })
    ).status,
    403,
  );
  assert.equal(
    (await fetch(origin + '/action', { method: 'POST', headers, body })).status,
    200,
  );
  assert.equal(s.saved.cap, 100);
});
