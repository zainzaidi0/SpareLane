'use strict';
const { isIPv4 } = require('node:net');
const { settle } = require('../engine');

function validate(c) {
  if (
    !c ||
    typeof c.interface !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,14}$/.test(c.interface) ||
    c.interface === 'lo'
  )
    throw Error('Expected a dedicated non-loopback interface');
  if (!Number.isInteger(c.mbps) || c.mbps < 5 || c.mbps > 1000)
    throw Error('mbps must be an integer between 5 and 1000');
  if (
    !Array.isArray(c.clients) ||
    c.clients.length < 2 ||
    c.clients.length > 32
  )
    throw Error('Expected 2 to 32 clients');
  const seen = new Set();
  for (const client of c.clients) {
    if (
      !client ||
      !isIPv4(client.ip) ||
      typeof client.name !== 'string' ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,23}$/.test(client.name) ||
      seen.has(client.ip) ||
      seen.has(client.name)
    )
      throw Error('Invalid or duplicate client');
    seen.add(client.ip);
    seen.add(client.name);
  }
  return c;
}

// All ids are hex as required by tc. 5% is isolated for unclassified traffic.
const id = (i) => '51ab:' + (16 + i).toString(16);
const rate = (c) => Math.floor((c.mbps * 950) / c.clients.length);
const pool = (c) => (rate(c) * c.clients.length) / 1000;
const root = '51ab:';
const remove = (c) => [
  'qdisc',
  'del',
  'dev',
  c.interface,
  'root',
  'handle',
  root,
];
function leaf(c, i, boost = false, op = 'change') {
  return [
    'class',
    op,
    'dev',
    c.interface,
    'parent',
    '51ab:1',
    'classid',
    id(i),
    'htb',
    'rate',
    rate(c) + 'kbit',
    'ceil',
    rate(c) * c.clients.length + 'kbit',
    'prio',
    boost ? '0' : '2',
    'quantum',
    '1514',
  ];
}

function plan(c) {
  validate(c);
  const dev = c.interface;
  const ops = [
    [
      'qdisc',
      'add',
      'dev',
      dev,
      'root',
      'handle',
      root,
      'htb',
      'default',
      'ff',
    ],
  ];
  for (const [suffix, kbps] of [
    ['1', rate(c) * c.clients.length],
    ['ff', c.mbps * 50],
  ]) {
    ops.push([
      'class',
      'add',
      'dev',
      dev,
      'parent',
      root,
      'classid',
      root + suffix,
      'htb',
      'rate',
      kbps + 'kbit',
      'ceil',
      kbps + 'kbit',
      'quantum',
      '1514',
    ]);
  }
  c.clients.forEach((client, i) => {
    ops.push(leaf(c, i, false, 'add'));
    ops.push(['qdisc', 'add', 'dev', dev, 'parent', id(i), 'fq_codel']);
    ops.push([
      'filter',
      'add',
      'dev',
      dev,
      'parent',
      root,
      'protocol',
      'ip',
      'prio',
      '1',
      'u32',
      'match',
      'ip',
      'dst',
      client.ip + '/32',
      'flowid',
      id(i),
    ]);
  });
  return ops;
}

function counters(c, rows) {
  return c.clients.map((client, i) => {
    const row = rows.find((r) => r.handle === id(i) || r.classid === id(i));
    const bytes = row?.bytes ?? row?.stats?.bytes;
    if (!Number.isSafeInteger(bytes) || bytes < 0)
      throw Error('Missing byte counter for ' + client.name);
    return bytes;
  });
}

class Session {
  constructor(c, run) {
    this.c = validate(c);
    this.run = run;
    this.owned = false;
    this.active = -1;
    this.balances = c.clients.map(() => 0);
    this.rates = c.clients.map(() => 0);
  }

  roots() {
    return this.run(['-j', 'qdisc', 'show', 'dev', this.c.interface]).filter(
      (r) => r.root,
    );
  }

  start() {
    const existing = this.roots();
    if (existing.length !== 1 || existing[0].kind !== 'noqueue')
      throw Error(
        'Refusing to touch an interface without a single noqueue root',
      );
    const [first, ...rest] = plan(this.c);
    this.run(first);
    this.owned = true;
    for (const args of rest) this.run(args);
    this.last = this.read();
    this.at = performance.now();
  }

  read() {
    return counters(
      this.c,
      this.run(['-j', '-s', 'class', 'show', 'dev', this.c.interface]),
    );
  }

  stop() {
    if (!this.owned) return;
    if (!this.roots().some((r) => r.kind === 'htb' && r.handle === root))
      throw Error('Root changed externally. Inspect the interface manually.');
    this.run(remove(this.c));
    this.owned = false;
  }

  boost(i) {
    if (this.active !== -1 || !this.balances[i] || this.balances[i] < 0.01)
      return false;
    this.run(leaf(this.c, i, true));
    this.active = i;
    this.until = performance.now() + 30000;
    return true;
  }

  cancel() {
    if (this.active !== -1) this.run(leaf(this.c, this.active));
    this.active = -1;
  }

  sample() {
    const next = this.read();
    const now = performance.now();
    const seconds = (now - this.at) / 1000;
    if (seconds <= 0) return;
    this.rates = next.map((bytes, i) => {
      if (bytes < this.last[i]) throw Error('Counter reset, aborting');
      return ((bytes - this.last[i]) * 8) / 1e6 / seconds;
    });
    this.balances = settle(
      pool(this.c),
      this.rates,
      this.balances,
      seconds,
      this.active,
    );
    this.last = next;
    this.at = now;
    if (
      this.active >= 0 &&
      (now >= this.until || this.balances[this.active] < 0.01)
    )
      this.cancel();
  }
}

module.exports = { validate, plan, pool, leaf, remove, counters, Session };
