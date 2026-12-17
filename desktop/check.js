'use strict';
// A fixed curl workload separate from the real wallet. No free-form commands.
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { Bridge } = require('./bridge');
const { once } = require('node:events');
const windows = process.platform === 'win32';
const binary = windows
  ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'curl.exe')
  : '/usr/bin/curl';
const bytes = 3000000;
class Check {
  constructor(live = false) {
    this.live = live;
    this.results = [];
    this.status = 'Starting';
    this.limit = 10;
  }
  view() {
    return {
      live: this.live,
      status: this.status,
      done: !!this.done,
      results: this.results,
      limit: this.limit,
      progress: Math.min(
        1,
        ((this.bridge?.bytes || 0) - this.startBytes || 0) / bytes,
      ),
    };
  }
  async run() {
    try {
      let resolve;
      if (!this.live) {
        const data = Buffer.alloc(bytes, 65);
        this.source = http.createServer((req, res) => {
          res
            .writeHead(200, { 'Content-Length': bytes, Connection: 'close' })
            .end(data);
        });
        this.source.listen(0, '127.0.0.1');
        await once(this.source, 'listening');
        if (this.done) return this.source.close();
        const port = this.source.address().port;
        resolve = async () => ({ host: '127.0.0.1', port });
      }
      const host = this.live ? 'speed.cloudflare.com' : 'fixture.example.org';
      const url = this.live
        ? 'https://speed.cloudflare.com/__down?bytes=' + bytes
        : 'http://fixture.example.org:443/sample';
      const bridge = (this.bridge = new Bridge('curl', host, resolve));
      bridge.start();
      await once(bridge.server, 'listening');
      if (this.done) return;
      let last = performance.now();
      this.timer = setInterval(() => {
        const now = performance.now();
        bridge.grant(this.limit, Math.min(100, now - last));
        last = now;
      }, 20);
      for (const [name, limit] of [
        ['Before', 10],
        ['Limited', 5],
        ['Restored', 10],
      ]) {
        if (this.done) return;
        this.status = name;
        this.startBytes = bridge.bytes;
        this.limit = limit;
        const seconds = await this.download(url, bridge);
        if (this.done) return;
        if (bridge.bytes - this.startBytes < bytes)
          throw Error('No proxy sample');
        this.results.push({
          name,
          limit,
          seconds,
          mbps: (bytes * 8) / 1e6 / seconds,
        });
      }
      this.stop('Complete');
    } catch {
      this.stop(
        this.live
          ? 'Could not complete the HTTPS check. Check curl and your internet connection.'
          : 'Local check failed. Verify that system curl is available.',
      );
    }
  }
  download(url, bridge) {
    return new Promise((resolve, reject) => {
      // stdin keeps the session password out of command-line arguments.
      const child = (this.child = spawn(
        binary,
        [
          '-q',
          '--config',
          '-',
          '--silent',
          '--fail',
          '--max-time',
          '45',
          '--http1.1',
          '--proxytunnel',
          '--proxy',
          'http://127.0.0.1:' + bridge.port,
          '--output',
          windows ? 'NUL' : '/dev/null',
          '--write-out',
          '%{http_code} %{size_download} %{time_total}',
          url,
        ],
        {
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'ignore'],
          env: {
            ...process.env,
            NO_PROXY: '',
            no_proxy: '',
            SSLKEYLOGFILE: '',
          },
        },
      ));
      let output = '';
      child.on('error', reject);
      child.stdin.on('error', () => {});
      child.stdin.end('proxy-user = "lane:' + bridge.password + '"\n');
      child.stdout.on('data', (chunk) => {
        output += chunk;
      });
      child.once('close', (code) => {
        this.child = null;
        const [status, n, seconds] = output.trim().split(/\s+/);
        if (
          code !== 0 ||
          status !== '200' ||
          Number(n) !== bytes ||
          !(Number(seconds) > 0)
        )
          return reject(Error('Incomplete check'));
        resolve(Number(seconds));
      });
    });
  }
  stop(reason = 'Stopped') {
    if (this.done) return;
    this.done = true;
    this.status = reason;
    clearInterval(this.timer);
    this.child?.kill();
    this.bridge?.stop();
    this.source?.close();
    this.source?.closeAllConnections();
  }
}
module.exports = Check;
