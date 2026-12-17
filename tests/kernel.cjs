// Launched only by kernel.sh on a temporary veth in an isolated network namespace.
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const { setTimeout: sleep } = require('node:timers/promises');
const { Session } = require('../linux/policy');
const config = { ...require('../linux/example.json'), mbps: 20 };
function tc(args) {
  const data = execFileSync('/usr/sbin/tc', args, { encoding: 'utf8' });
  return args.includes('-j') ? JSON.parse(data) : data;
}
async function run() {
  const session = new Session(config, tc);
  try {
    session.start();
    const packet = Buffer.alloc(1200);
    const socket = dgram.createSocket('udp4');
    try {
      for (let i = 0; i < 100; i++) {
        for (let j = 0; j < 10; j++) socket.send(packet, 9876, '192.0.2.3');
        await sleep(6);
      }
      await sleep(200);
    } finally {
      socket.close();
    }
    session.sample();
    console.log('Measured Mbps', session.rates, 'credit MB', session.balances);
    assert.ok(session.rates[1] > 4.75);
    assert.ok(session.boost(0));
    session.cancel();
    assert.equal(session.active, -1);
  } finally {
    session.stop();
  }
  assert.equal(session.roots()[0].kind, 'noqueue');
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
