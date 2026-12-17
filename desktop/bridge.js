'use strict';
// One temporary, authenticated HTTP CONNECT listener per opted-in group.
// The client negotiates TLS directly with the destination. We only pace bytes.
const http = require('node:http');
const net = require('node:net');
const dns = require('node:dns').promises;
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { validate, publicIP } = require('./transfer');

function checkedHost(text) {
  if (
    typeof text !== 'string' ||
    text.length > 253 ||
    !text
      .split('.')
      .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
  )
    throw Error('Enter one public hostname without a protocol, port or path.');
  return validate('https://' + text + '/').hostname;
}
async function resolvePublic(host, lookup = (h) => dns.resolve4(h)) {
  const addresses = await lookup(host);
  if (!addresses.length || !addresses.every(publicIP))
    throw Error('Public IPv4 required.');
  return { host: addresses[0], port: 443, family: 4 };
}
function reject(socket, status) {
  const challenge =
    status === 407 ? 'Proxy-Authenticate: Basic realm="SpareLane"\r\n' : '';
  socket.end(
    'HTTP/1.1 ' +
      status +
      ' Rejected\r\n' +
      challenge +
      'Content-Length: 0\r\nConnection: close\r\n\r\n',
  );
  socket.destroySoon();
}
class Bridge {
  constructor(label, host, resolve = resolvePublic) {
    if (
      typeof label !== 'string' ||
      !/^[a-z0-9][a-z0-9 _.()-]{0,31}$/i.test(label)
    )
      throw Error('Use a short app label with letters, numbers or spaces.');
    this.name = label;
    this.host = checkedHost(host);
    this.resolve = resolve;
    this.password = randomBytes(24).toString('hex');
    this.auth = Buffer.from(
      'Basic ' + Buffer.from('lane:' + this.password).toString('base64'),
    );
    this.state = 'Starting';
    this.bytes = this.size = this.credit = 0;
    this.sockets = new Set();
    this.pairs = new Set();
    this.until = performance.now() + 300000;
    this.server = http.createServer(
      { maxHeaderSize: 8192, headersTimeout: 10000 },
      (_, res) => {
        res.writeHead(405, { Connection: 'close' }).end();
      },
    );
    this.server.maxConnections = 16;
    this.server.on('connection', (s) => {
      this.sockets.add(s);
      s.on('error', () => s.destroy());
      s.once('close', () => this.sockets.delete(s));
      s.setTimeout(10000, () => s.destroy());
    });
    this.server.on('connect', (req, s, head) => this.accept(req, s, head));
    this.server.on('error', () => this.stop('Local port unavailable'));
  }
  start() {
    this.server.listen(0, '127.0.0.1', () => {
      if (this.done) return this.server.close();
      this.port = this.server.address().port;
      this.state = 'Ready';
    });
  }
  async accept(req, client, head) {
    const auth = Buffer.from(req.headers['proxy-authorization'] || '');
    if (auth.length !== this.auth.length || !timingSafeEqual(auth, this.auth))
      return reject(client, 407);
    if (
      this.done ||
      req.url.toLowerCase() !== this.host + ':443' ||
      req.headers['content-length'] ||
      req.headers['transfer-encoding']
    )
      return reject(client, 403);
    client.pause();
    let remote;
    try {
      const addr = await this.resolve(this.host);
      if (this.done || client.destroyed) return client.destroy();
      remote = net.createConnection(addr);
    } catch {
      if (!client.destroyed) reject(client, 502);
      return;
    }
    const pair = { remote, client };
    const drop = () => {
      this.pairs.delete(pair);
      remote.destroy();
      if (!this.pairs.size && !this.done) {
        this.until = performance.now() + 300000;
        this.state = 'Ready';
        this.credit = 0;
      }
    };
    client.once('close', drop);
    remote.once('error', () => client.destroy());
    remote.once('close', () => {
      if (!remote.readableEnded) client.destroy();
    });
    remote.setTimeout(10000, () => remote.destroy());
    remote.once('connect', () => {
      if (this.done || client.destroyed) return remote.destroy();
      remote.setTimeout(120000);
      client.setTimeout(120000);
      this.pairs.add(pair);
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) remote.write(head);
      client.pipe(remote);
      // Spend unused allowance as more data arrives between scheduler ticks.
      // Reading zero lets Node emit end after the last exact-size read.
      const ready = () => {
        if (this.done || remote.destroyed) return;
        if (!remote.readableLength) {
          remote.read(0);
          return;
        }
        this.state = 'Running';
        if (this.credit >= 1) this.distribute(this.writablePairs());
      };
      client.on('drain', ready);
      remote.on('readable', ready);
      remote.once('end', () => client.end());
    });
  }
  grant(rate, ms) {
    if (this.done) return;
    if (!this.pairs.size && performance.now() >= this.until)
      return this.stop('Idle timeout');
    if (this.state !== 'Running') return;
    const ready = this.writablePairs();
    if (!ready.length) {
      this.state = 'Ready';
      this.credit = 0;
      return;
    }
    this.credit = Math.min(rate * 125 * 100, this.credit + rate * ms * 125);
    this.distribute(ready);
  }
  writablePairs() {
    return [...this.pairs].filter(
      (p) =>
        !p.client.destroyed &&
        !p.client.writableNeedDrain &&
        p.remote.readableLength,
    );
  }
  distribute(ready) {
    // One aggregate allowance, split among streams that can make progress.
    while (ready.length && this.credit >= 1) {
      const share = Math.min(
        65536,
        Math.max(1, Math.floor(this.credit / ready.length)),
      );
      const next = [];
      for (const p of ready) {
        if (this.credit < 1) break;
        const { client, remote } = p;
        const chunk = remote.read(
          Math.min(share, Math.floor(this.credit), remote.readableLength),
        );
        if (!chunk || !chunk.length) continue;
        this.credit -= chunk.length;
        this.bytes += chunk.length;
        if (client.write(chunk) && remote.readableLength) next.push(p);
        if (!remote.readableLength) remote.read(0);
      }
      ready = next;
    }
  }
  stop(reason = 'Disconnected') {
    if (this.done) return;
    this.done = true;
    this.state = reason;
    this.server.close();
    for (const s of this.sockets) s.destroy();
    for (const { remote } of this.pairs) remote.destroy();
    this.pairs.clear();
  }
  details() {
    return {
      host: this.host,
      port: this.port,
      password: this.password,
      connections: this.pairs.size,
    };
  }
}
module.exports = { Bridge, checkedHost, resolvePublic };
