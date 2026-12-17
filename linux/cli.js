'use strict';
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { createInterface } = require('node:readline');
const { plan, validate, Session, remove, pool } = require('./policy');

function tc(args) {
  const data = execFileSync('/usr/sbin/tc', args, {
    encoding: 'utf8',
    timeout: 3000,
    env: { PATH: '/usr/sbin:/usr/bin:/sbin:/bin', LC_ALL: 'C' },
  });
  return args.includes('-j') ? JSON.parse(data) : data;
}

function main([file, flag, device, ...rest]) {
  if (!file || rest.length || (flag && flag !== '--apply'))
    throw Error('Usage: node linux/cli.js CONFIG.json [--apply INTERFACE]');
  const c = validate(JSON.parse(readFileSync(file, 'utf8')));
  console.log(
    'Client pool:',
    pool(c),
    'Mbps. Unmatched traffic including IPv6 capped at 5%.',
  );
  if (!flag) {
    console.log('DRY RUN. No changes.');
    for (const args of plan(c)) console.log('tc', ...args);
    return;
  }
  if (
    device !== c.interface ||
    process.platform !== 'linux' ||
    !process.stdin.isTTY
  )
    throw Error(
      'Apply requires a Linux terminal and exact interface confirmation',
    );
  const session = new Session(c, tc);
  let timer,
    input,
    closed = false;
  function stop(error) {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    input?.close();
    if (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
    try {
      session.stop();
    } catch (e) {
      console.error(
        e.message,
        'Check ownership before manual cleanup: tc',
        ...remove(c),
      );
      process.exitCode = 1;
    }
  }
  function guarded(fn) {
    return (...args) => {
      if (closed) return;
      try {
        fn(...args);
      } catch (e) {
        stop(e);
      }
    };
  }
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.once(sig, () => stop());
  guarded(() => {
    session.start();
    console.log('Commands: boost NAME | cancel | status | quit');
    function status() {
      console.table(
        c.clients.map(({ name }, i) => ({
          name,
          Mbps: session.rates[i].toFixed(2),
          creditMB: session.balances[i].toFixed(2),
          priority: session.active === i,
        })),
      );
    }
    input = createInterface({ input: process.stdin, output: process.stdout });
    input.on('close', () => stop());
    input.on('SIGINT', () => stop());
    input.on(
      'line',
      guarded((line) => {
        const cmd = line.trim();
        if (cmd === 'quit') return stop();
        session.sample();
        if (cmd === 'cancel') session.cancel();
        else if (cmd.startsWith('boost ')) {
          const i = c.clients.findIndex((x) => x.name === cmd.slice(6));
          if (!session.boost(i))
            console.log('Check name, balance and active priority.');
        } else if (cmd !== 'status')
          console.log('Use boost NAME, cancel, status or quit.');
        status();
      }),
    );
    timer = setInterval(
      guarded(() => session.sample()),
      1000,
    );
  })();
}
try {
  main(process.argv.slice(2));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
