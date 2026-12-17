'use strict';
// Three application-level clients sharing a controlled download budget.
// No driver, packet capture, global QoS rule, shell commands or router login.
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { setTimeout: sleep } = require('node:timers/promises');
const { allocate, settle } = require('../engine');

const CAPACITY = 150;
const LIGHT = 45;
const COMPACT = 60;
const SMALL_SIZES = [33000000, 37000000, 10000000];
const BLOCK_MS = 2400;
const SIZES = [80000000, 90000000, 25000000];
const NAMES = ['Desk', 'Backup', 'Phone'];
const PHASES = ['Earn', 'Normal', 'Boost', 'Restore'];
const total = (values) => values.reduce((a, b) => a + b, 0);
const fmt = (v) => v.toFixed(2);
const clock = () => performance.now();

function schedule(stage, credit, capacity = CAPACITY) {
  const priority = stage === 2 && credit > 0.001 ? 0 : -1;
  const demand = stage === 0 ? [0, 150, 150] : [150, 150, 0];
  return { priority, limits: allocate(capacity, demand, priority) };
}

async function loopback(sizes) {
  const chunk = Buffer.alloc(65536, 0x53);
  const server = http.createServer((req, res) => {
    const size = Number(req.url.slice(1));
    if (!sizes.includes(size)) {
      res.writeHead(404).end();
      return;
    }
    let left = size;
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': size,
    });
    function push() {
      while (left && !res.destroyed) {
        const count = Math.min(chunk.length, left);
        left -= count;
        if (!res.write(chunk.subarray(0, count))) {
          res.once('drain', push);
          return;
        }
      }
      if (!res.destroyed) res.end();
    }
    push();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

function open(size, port, signal, failed) {
  const url = port
    ? 'http://127.0.0.1:' + port + '/' + size
    : 'https://speed.cloudflare.com/__down?bytes=' + size;
  return new Promise((resolve, reject) => {
    const req = (port ? http : https).get(
      url,
      {
        agent: false,
        signal,
        headers: {
          'Accept-Encoding': 'identity',
          'User-Agent': 'SpareLane/0.2',
        },
      },
      (res) => {
        res.on('error', failed);
        const length = res.headers['content-length'];
        const type = res.headers['content-type'] || '';
        if (
          res.statusCode !== 200 ||
          (length && +length !== size) ||
          type.startsWith('text/html') ||
          (res.headers['content-encoding'] &&
            res.headers['content-encoding'] !== 'identity')
        ) {
          res.destroy();
          reject(
            Error(
              'Unexpected download response (HTTP ' + res.statusCode + ').',
            ),
          );
          return;
        }
        // Paused read mode supplies backpressure to the TCP stream.
        res.pause();
        resolve(res);
      },
    );
    req.on('error', (e) => {
      failed(e);
      reject(e);
    });
  });
}

// Only count bytes returned to the application. Never assume a scheduled
// transfer actually happened. Limit catch-up after a slow or blocked read.
function consume(stream, budget) {
  let bytes = 0;
  while (budget > 0) {
    if (stream.errored) throw stream.errored;
    const available = stream.readableLength;
    if (!available) {
      stream.read(0);
      break;
    }
    const data = stream.read(Math.min(available, budget));
    if (!data) break;
    bytes += data.length;
    budget -= data.length;
  }
  return bytes;
}

// A 64 KiB read every 15 ms tops out around 35 Mbps. A timer issues
// byte allowances. OS read completions can use the remainder of the
// SAME allowance without waiting for another timer tick.
function pacedReader(stream) {
  let budget = 0;
  let bytes = 0;
  let failure;
  function drain() {
    if (failure || budget < 1) return;
    try {
      const used = consume(stream, Math.floor(budget));
      budget -= used;
      bytes += used;
    } catch (err) {
      failure = err;
    }
  }
  stream.on('readable', drain);
  return {
    grant(rate, ms) {
      if (failure) throw failure;
      budget = Math.min(budget + rate * ms * 125, rate * 80 * 125);
      drain();
      if (failure) throw failure;
    },
    get bytes() {
      return bytes;
    },
    close() {
      stream.off('readable', drain);
      budget = 0;
    },
  };
}

// Close the priority window at the first settlement tick that uses the
// funded amount. Never mix post-expiry ordinary reads into its rate.
function exhausted(bytes, ms, capacity, credit) {
  return bytes / 1e6 - ((capacity / 3) * ms) / 8000 >= credit;
}
async function measure(streams, check, progress, capacity) {
  let balances = [0, 0, 0];
  const results = [];
  for (let stage = 0; stage < 4; stage++) {
    const start = clock();
    let last = start;
    let priorityMs = 0;
    const readers = streams.map(pacedReader);
    const { priority, limits } = schedule(stage, balances[0], capacity);
    try {
      while (last - start < BLOCK_MS) {
        await sleep(10);
        check();
        const now = clock();
        const elapsed = now - last;
        if (elapsed > 500)
          throw Error(
            'Long scheduling pause. Close busy programs and try again.',
          );
        if (priority === 0) priorityMs += elapsed;
        readers.forEach((reader, i) => reader.grant(limits[i], elapsed));
        last = now;
        if (
          priority === 0 &&
          exhausted(readers[0].bytes, priorityMs, capacity, balances[0])
        )
          break;
      }
    } finally {
      readers.forEach((reader) => reader.close());
    }
    const counts = readers.map((reader) => reader.bytes);
    const seconds = (last - start) / 1000;
    const rates = counts.map((b) => (b * 8) / 1e6 / seconds);
    const previous = balances[0];
    balances = settle(
      capacity,
      rates,
      balances,
      seconds,
      priorityMs > 0 ? 0 : -1,
    );
    if (priority === 0 && exhausted(counts[0], priorityMs, capacity, previous))
      balances[0] = 0;
    const row = {
      phase: stage === 2 && priority < 0 ? 'NoBoost' : PHASES[stage],
      rates,
      seconds,
      priorityMs,
      wallet: balances[0],
      previous,
      bytes: total(counts),
    };
    results.push(row);
    progress(row);
  }
  return results;
}
function verdict(rows, capacity = CAPACITY) {
  const [earn, normal, boost, restore] = rows;
  if (!boost.priorityMs)
    return 'No boost. Desk had no usable credits when priority was requested.';
  const issues = [];
  if (boost.priorityMs < 500) issues.push('priority lasted less than 0.5 s');
  const low = rows.filter((row) => total(row.rates) < 0.9 * capacity);
  if (low.length)
    issues.push(
      'below 90% of target in ' +
        low
          .map((row) => row.phase + ' (' + fmt(total(row.rates)) + ' Mbps)')
          .join(', '),
    );
  if (Math.abs(normal.rates[0] - restore.rates[0]) > capacity * 0.05)
    issues.push('ordinary rates differed by over 10% of their target');
  if (
    boost.rates[0] <= Math.max(normal.rates[0], restore.rates[0]) ||
    boost.rates[1] >= Math.min(normal.rates[1], restore.rates[1])
  )
    issues.push('expected rate shift was unclear');
  if (boost.wallet >= boost.previous) issues.push('no wallet debit');
  if (issues.length)
    return 'Inconclusive comparison: ' + issues.join('; ') + '.';
  return 'Boost and return to ordinary sharing observed in the test streams.';
}
async function run(online, progress = () => {}, capacity = CAPACITY) {
  if (
    capacity !== CAPACITY &&
    capacity !== COMPACT &&
    (capacity !== LIGHT || online)
  )
    throw Error('Invalid test profile');
  const sizes = capacity === COMPACT ? SMALL_SIZES : SIZES;
  const server = online ? null : await loopback(sizes);
  const abort = new AbortController();
  let fault;
  const timer = setTimeout(() => abort.abort(), 30000);
  try {
    const streams = await Promise.all(
      sizes.map((size) =>
        open(size, server?.address().port, abort.signal, (e) => {
          fault = e;
        }),
      ),
    );
    return await measure(
      streams,
      () => {
        if (fault) throw fault;
      },
      progress,
      capacity,
    );
  } finally {
    clearTimeout(timer);
    abort.abort();
    if (server) {
      server.closeAllConnections();
      server.close();
    }
  }
}
function print(row) {
  console.log(
    [
      row.phase,
      ...row.rates.map(fmt),
      fmt(row.wallet),
      fmt(row.seconds),
      fmt(total(row.rates)),
    ]
      .map((x) => x.padEnd(12))
      .join(''),
  );
}
function report(rows, online, capacity) {
  const mode = online
    ? capacity === COMPACT
      ? 'Internet60'
      : 'Internet'
    : capacity === LIGHT
      ? 'Local45'
      : 'Local';
  const csv = [
    'mode,phase,seconds,desk_mbps,backup_mbps,phone_mbps,desk_credit_mb,priority_ms,bytes_read,target_mbps,pool_mbps',
    ...rows.map((r) =>
      [
        mode,
        r.phase,
        fmt(r.seconds),
        ...r.rates.map(fmt),
        fmt(r.wallet),
        Math.round(r.priorityMs),
        r.bytes,
        capacity,
        fmt(total(r.rates)),
      ].join(','),
    ),
  ];
  const filename = path.join(
    __dirname,
    '..',
    'SpareLane-' + mode + '-' + Date.now() + '.csv',
  );
  try {
    fs.writeFileSync(filename, csv.join('\r\n') + '\r\n', { flag: 'wx' });
    console.log(
      'CSV saved in the project folder as ' + path.basename(filename),
    );
  } catch {
    console.warn('Cannot save CSV here. Copy the table above.');
  }
}
async function main() {
  const flags = process.argv.slice(2);
  const compact = flags[0] === '--internet-small';
  const online = compact || flags[0] === '--internet';
  const capacity = compact
    ? COMPACT
    : flags[0] === '--light'
      ? LIGHT
      : CAPACITY;
  if (
    flags.length > 1 ||
    (flags.length && !online && capacity !== LIGHT && flags[0] !== '--local')
  )
    throw Error(
      'Use --local (default), --light --internet or --internet-small.',
    );
  console.log(
    '\nSpareLane 0.2.2  |  ' +
      (online
        ? 'INTERNET / Cloudflare, up to ' +
          (compact ? 80 : 195) +
          ' MB plus overhead'
        : 'LOCAL / loopback only'),
  );
  console.log(
    capacity + ' Mbps controlled pool. Three test clients on this PC.',
  );
  console.log('Application throughput in Mbps. Desk wallet in MB.\n');
  console.log(
    ['Phase', ...NAMES, 'Wallet', 'Seconds', 'Total']
      .map((x) => x.padEnd(12))
      .join(''),
  );
  const rows = await run(online, print, capacity);
  console.log('\n' + verdict(rows, capacity));
  if (rows[2].priorityMs)
    console.log(
      'Desk boost vs Restore: ' +
        fmt(rows[2].rates[0] - rows[3].rates[0]) +
        ' Mbps during priority only.',
    );
  console.log('Desk priority time: ' + fmt(rows[2].priorityMs / 1000) + ' s.');
  console.log('No system-wide or router speed change.');
  if (!online && capacity === CAPACITY && !rows[2].priorityMs)
    console.log('Try option 3 for the local 45 Mbps profile.');
  report(rows, online, capacity);
}
if (require.main === module)
  main().catch((e) => {
    console.error('Test stopped: ' + e.message);
    console.error(
      'Check Node.js 22/24 and connectivity. Local mode needs no internet.',
    );
    process.exitCode = 1;
  });
module.exports = { run, schedule, verdict, consume, pacedReader, exhausted };
