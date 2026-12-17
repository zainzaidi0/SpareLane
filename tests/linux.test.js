const test = require('node:test');
const assert = require('node:assert/strict');
const example = require('../linux/example.json');
const { Session, plan, pool, counters, validate } = require('../linux/policy');

function fixture(kind = 'noqueue', fail = 0) {
  let current = { root: true, kind };
  const calls = [];
  const rows = example.clients.map((_, i) => ({
    handle: '51ab:1' + i,
    bytes: 0,
  }));
  const session = new Session(example, (args) => {
    calls.push(args.join(' '));
    if (calls.length === fail) throw Error('injected fault');
    if (args[0] === '-j') return args.includes('class') ? rows : [current];
    if (args[0] === 'qdisc' && args.includes('root') && args.includes('add'))
      current = { root: true, kind: 'htb', handle: '51ab:' };
  });
  return {
    session,
    calls,
    rows,
    replace: () => {
      current.handle = '123:';
    },
  };
}
test('bad configs rejected before apply', () => {
  for (const mod of [
    { interface: 'lo' },
    { interface: '-f' },
    { mbps: NaN },
    { mbps: 0 },
    { clients: [example.clients[0], example.clients[0]] },
    { clients: [{}, {}] },
  ])
    assert.throws(() => validate({ ...example, ...mod }));
});
test('dry plan uses distinct addresses, FQ-CoDel and a bounded default class', () => {
  const commands = plan(example).map((cmd) => cmd.join(' '));
  assert.equal(pool(example), 95);
  assert.equal(commands.filter((x) => x.includes('fq_codel')).length, 4);
  assert.match(commands[2], /5000kbit ceil 5000kbit/);
  assert.match(commands.at(-1), /192.0.2.5\/32 flowid 51ab:13/);
});
test('never remove pre-existing queues', () => {
  const { session, calls } = fixture('mq');
  assert.throws(() => session.start());
  session.stop();
  assert.equal(calls.length, 1);
});
test('partial install rolls back owned root', () => {
  const { session, calls } = fixture('noqueue', 4);
  assert.throws(() => session.start());
  session.stop();
  assert.match(calls.at(-1), /qdisc del dev sl-lan root handle 51ab:/);
});
test('failure to add root cannot trigger deletion', () => {
  const { session, calls } = fixture('noqueue', 2);
  assert.throws(() => session.start());
  session.stop();
  assert.equal(calls.length, 2);
});
test('another owner replaced our root', () => {
  const { session, replace } = fixture();
  session.start();
  replace();
  assert.throws(() => session.stop(), /externally/);
});
test('unknown counters stop accounting', () => {
  assert.throws(() => counters(example, []));
  const { session, rows } = fixture();
  rows[1].bytes = 20;
  session.start();
  rows[1].bytes = 0;
  assert.throws(() => session.sample(), /reset/);
});
test('live counters, earning, exclusivity, spending and expiry', () => {
  const { session, rows, calls } = fixture();
  session.start();
  assert.equal(session.boost(0), false);
  session.at -= 1000;
  rows[1].bytes = 10000000;
  session.sample();
  assert.ok(session.balances[0] > 1);
  assert.ok(session.boost(0));
  assert.match(calls.at(-1), /prio 0 /);
  assert.equal(session.boost(2), false);
  session.at -= 1000;
  rows[0].bytes = 10500000;
  session.sample();
  assert.equal(session.active, -1);
  assert.match(calls.at(-1), /prio 2 /);
  session.boost(1);
  session.until = -1;
  session.sample();
  assert.equal(session.active, -1);
  session.stop();
});
