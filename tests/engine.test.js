const test = require('node:test');
const assert = require('node:assert/strict');
const { allocate, settle } = require('../engine');

test('studio, before and during priority', () => {
  const demand = [85, 75, 4, 6];
  assert.deepEqual(allocate(100, demand), [45, 45, 4, 6]);
  assert.deepEqual(allocate(100, demand, 0), [65, 25, 4, 6]);
});
test('a full house protects all four shares', () => {
  assert.deepEqual(allocate(100, [99, 98, 97, 96], 1), [25, 25, 25, 25]);
});
test('no points for a silent link or unclaimed spare', () => {
  assert.deepEqual(settle(100, [0, 0], [0, 0], 600), [0, 0]);
  assert.deepEqual(settle(100, [10, 10], [0, 0], 600), [0, 0]);
});
test('credit only the 10 Mbps actually borrowed, split in proportion to spare', () => {
  assert.deepEqual(settle(90, [10, 0, 40], [0, 0, 0], 8), [4, 6, 0]);
});
test('a lender can spend earned credits later', () => {
  const prior = settle(100, [0, 100], [0, 0], 8);
  assert.deepEqual(prior, [50, 0]);
  assert.deepEqual(settle(100, [90, 10], prior, 8, 0), [10, 40]);
});
test('credit limits and partial seconds', () => {
  assert.deepEqual(settle(100, [100, 0], [1, 499], 0.5, 0), [0, 500]);
});
test('5,000 reproducible allocations preserve capacity, demand and floors', () => {
  let seed = 4;
  const rand = () => (seed = (16807 * seed) % 2147483647) / 2147483647;
  for (let k = 0; k < 5000; k++) {
    const cap = 1 + 999 * rand();
    const demands = Array.from(
      { length: 2 + Math.floor(15 * rand()) },
      () => rand() * cap * 0.6,
    );
    const id = k % demands.length;
    const rates = allocate(cap, demands, id);
    const sum = (xs) => xs.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum(rates) - Math.min(cap, sum(demands))) < 1e-6);
    rates.forEach((r, i) => {
      assert.ok(r <= demands[i] + 1e-6);
      assert.ok(r >= Math.min(cap / demands.length, demands[i]) - 1e-6);
    });
    assert.ok(rates[id] >= allocate(cap, demands)[id] - 1e-6);
  }
});
