// Optional offline integration check for Unix-like development environments.
'use strict';
const { execFileSync, execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const https = require('node:https');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { Session } = require('../desktop/session');
const { setTimeout: wait } = require('node:timers/promises');
async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sparelane-tls-'));
  const s = new Session(dir);
  const target = 'files.example.org';
  const cert = path.join(dir, 'cert.pem'),
    key = path.join(dir, 'key.pem');
  let server, timer;
  try {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        key,
        '-out',
        cert,
        '-days',
        '1',
        '-subj',
        '/CN=' + target,
        '-addext',
        'subjectAltName=DNS:' + target,
      ],
      { stdio: 'ignore' },
    );
    const data = Buffer.alloc(48000000, 71);
    server = https.createServer(
      { key: fs.readFileSync(key), cert: fs.readFileSync(cert) },
      (req, res) => {
        assert.equal(req.headers['proxy-authorization'], undefined);
        res
          .writeHead(200, {
            'Content-Length': data.length,
            Connection: 'close',
          })
          .end(data);
      },
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    s.action({ type: 'cap', value: 60 });
    s.action({ type: 'automatic', value: 0 });
    timer = setInterval(() => s.tick(), 20);
    async function request(lane) {
      s.action({
        type: 'connectApp',
        lane,
        host: target,
        label: 'Test ' + lane,
      });
      const b = s.jobs[lane];
      await once(b.server, 'listening');
      b.resolve = async () => ({
        host: '127.0.0.1',
        port: server.address().port,
      });
      const dest = path.join(dir, lane + '.bin');
      const child = execFile('curl', [
        '-q',
        '-K',
        '-',
        '--fail',
        '--max-time',
        '30',
        '--noproxy',
        '',
        '--proxy',
        'http://127.0.0.1:' + b.port,
        '--cacert',
        cert,
        '-o',
        dest,
        'https://' + target + '/data',
      ]);
      child.stdin.end('proxy-user = "lane:' + b.password + '"\n');
      const [code] = await once(child, 'close');
      assert.equal(code, 0);
      assert.ok(data.equals(fs.readFileSync(dest)));
    }
    const background = request(1);
    background.catch(() => {});
    for (let n = 0; n < 50 && s.saved.wallet[0] < 5.2; n++) await wait(100);
    assert.ok(s.saved.wallet[0] >= 5);
    const focus = request(0);
    focus.catch(() => {});
    const readings = [];
    for (let i = 0; i < 18; i++) {
      await wait(500);
      readings.push({
        focus: s.rates[0].toFixed(2),
        backup: s.rates[1].toFixed(2),
        priority: s.priority,
        wallet: s.saved.wallet[0].toFixed(2),
      });
    }
    await Promise.all([background, focus]);
    console.table(readings);
    assert.ok(
      s.saved.boosts.some(
        (x) => x.mode === 'Auto' && x.spent > 0 && x.rate > 34,
      ),
    );
    assert.equal(s.priority, -1);
    console.log(
      'Verified TLS, both files, credit earning, automatic boost and expiry.',
    );
  } finally {
    clearInterval(timer);
    s.close();
    server?.closeAllConnections();
    server?.close();
    fs.rmSync(dir, { force: true, recursive: true });
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
