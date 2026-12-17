'use strict';
const https = require('node:https');
const dns = require('node:dns').promises;
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');

const MAX = 10_000_000_000;
const blocked = new net.BlockList();
for (const cidr of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
]) {
  const [ip, bits] = cidr.split('/');
  blocked.addSubnet(ip, Number(bits));
}
function publicIP(ip) {
  return !!net.isIPv4(ip) && !blocked.check(ip);
}
function validate(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw Error('Enter a full HTTPS download link.');
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    net.isIP(url.hostname) ||
    !/^[a-z0-9.-]+\.[a-z]{2,63}$/.test(url.hostname) ||
    /\.(local|localhost|internal|lan)$/.test(url.hostname)
  )
    throw Error('Use a public HTTPS hostname on port 443 without credentials.');
  return url;
}
function safeName(url) {
  let last = url.pathname.split('/').pop() || 'file';
  try {
    last = decodeURIComponent(last);
  } catch {}
  const ext = path.extname(last).toLowerCase();
  const stem =
    path
      .basename(last, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .slice(0, 60) || 'file';
  const allowed =
    /^\.(zip|pdf|txt|jpg|jpeg|png|webp|mp3|mp4|mov|webm|wav|gz|tar|7z|iso|bin)$/;
  return (
    'SL-' +
    stem +
    '-' +
    randomUUID().slice(0, 10) +
    (allowed.test(ext) ? ext : '.download')
  );
}
async function request(value, signal, hops = 0) {
  const url = validate(value);
  if (hops > 5) throw Error('Too many redirects.');
  const address = (await dns.resolve4(url.hostname)).find(publicIP);
  if (!address) throw Error('This download requires a public IPv4 address.');
  signal.throwIfAborted();
  // Pin the verified destination; TLS still checks the original hostname.
  const response = await new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        agent: false,
        family: 4,
        autoSelectFamily: false,
        signal,
        lookup: (_host, _opts, cb) => cb(null, address, 4),
        headers: {
          'Accept-Encoding': 'identity',
          'User-Agent': 'SpareLane/0.5',
        },
      },
      resolve,
    );
    req.once('error', reject);
  });
  response.on('error', () => {});
  const { statusCode: code, headers } = response;
  if ([301, 302, 303, 307, 308].includes(code) && headers.location) {
    response.destroy();
    return request(new URL(headers.location, url), signal, hops + 1);
  }
  if (
    code !== 200 ||
    /^text\/html|^application\/xhtml/i.test(headers['content-type'] || '') ||
    (headers['content-encoding'] && headers['content-encoding'] !== 'identity')
  ) {
    response.destroy();
    throw Error('Expected a direct file (HTTP ' + code + ').');
  }
  response.pause();
  return response;
}

class Transfer {
  constructor(url, folder, connect = request) {
    this.url = validate(url);
    this.folder = folder;
    this.connect = connect;
    this.name = safeName(this.url);
    this.file = path.join(folder, this.name);
    this.part = this.file + '.part';
    this.abort = new AbortController();
    this.hash = createHash('sha256');
    this.state = 'Connecting';
    this.size = 0;
    this.bytes = 0;
    this.credit = 0;
    this.last = performance.now();
  }
  async start() {
    const timer = setTimeout(() => this.stop('Connection timeout'), 30000);
    try {
      const input = await this.connect(this.url, this.abort.signal);
      if (this.done) {
        input.destroy();
        return;
      }
      this.input = input;
      const length = Number(input.headers['content-length'] || 0);
      if (!Number.isSafeInteger(length) || length < 0 || length > MAX)
        throw Error('File exceeds the 10 GB limit.');
      this.size = length;
      fs.mkdirSync(this.folder, { recursive: true });
      this.fd = fs.openSync(this.part, 'wx', 0o600);
      this.owned = true;
      this.state = 'Running';
      this.last = performance.now();
      input.once('error', () => this.stop('Connection interrupted'));
      input.once('aborted', () => this.stop('Connection interrupted'));
      input.once('end', () => this.finish());
      input.on('readable', () => this.drain());
    } catch (e) {
      const reason =
        /^(Use a public|This download|Expected a direct|Too many redirects|File exceeds)/.test(
          e.message,
        )
          ? e.message
          : 'Cannot start download. Check link, disk and connection.';
      this.stop(reason);
    } finally {
      clearTimeout(timer);
    }
  }
  grant(rate, ms) {
    if (this.state !== 'Running' || this.done) return;
    if (performance.now() - this.last > 60000)
      return this.stop('No data for 60 seconds');
    this.credit = Math.min(this.credit + rate * ms * 125, rate * 125 * 100);
    this.drain();
  }
  drain() {
    if (this.done || this.state !== 'Running') return;
    try {
      while (this.credit >= 1 && this.input.readableLength) {
        const data = this.input.read(
          Math.min(Math.floor(this.credit), this.input.readableLength, 65536),
        );
        if (!data) break;
        if (this.bytes + data.length > MAX)
          return this.stop('File exceeds the 10 GB limit');
        if (fs.writeSync(this.fd, data) !== data.length)
          throw Error('Short write');
        this.hash.update(data);
        this.bytes += data.length;
        this.credit -= data.length;
        this.last = performance.now();
      }
      if (!this.input.readableLength) this.input.read(0);
    } catch {
      this.stop('Read or disk write failed');
    }
  }
  pause() {
    if (this.state === 'Running') {
      this.state = 'Paused';
      this.credit = 0;
    } else if (this.state === 'Paused') {
      this.last = performance.now();
      this.state = 'Running';
    }
  }
  finish() {
    if (this.done) return;
    if (
      !this.input.complete ||
      !this.bytes ||
      (this.size && this.size !== this.bytes)
    )
      return this.stop('Incomplete transfer');
    try {
      fs.closeSync(this.fd);
      this.fd = undefined;
      if (process.platform === 'win32')
        fs.writeFileSync(
          this.part + ':Zone.Identifier',
          '[ZoneTransfer]\r\nZoneId=3\r\n',
        );
      if (fs.existsSync(this.file)) throw Error();
      fs.renameSync(this.part, this.file);
      this.owned = false;
      this.digest = this.hash.digest('hex');
      this.state = 'Saved';
      this.done = true;
    } catch {
      this.stop('Cannot finalize file. Use a writable local NTFS folder.');
    }
  }
  stop(reason = 'Cancelled') {
    if (this.done) return;
    this.done = true;
    this.state = reason;
    this.abort.abort();
    this.input?.destroy();
    if (this.fd !== undefined) {
      try {
        fs.closeSync(this.fd);
      } catch {}
    }
    if (this.owned) {
      try {
        fs.unlinkSync(this.part);
      } catch {}
    }
  }
}
module.exports = { Transfer, publicIP, validate, safeName };
