// Deterministic two-stage experiment. No network access.
const { allocate, settle } = require('../engine');
const sum = (values) => values.reduce((a, b) => a + b, 0);
const initial = [0, 0, 0, 0];
const first = allocate(100, [5, 95, 25, 25]);
const balance = settle(100, first, initial, 60);
const demand = [85, 75, 4, 6];
const ordinary = allocate(100, demand);
const boosted = allocate(100, demand, 0);
console.log(
  'First minute: Desk contributes 20 Mbps, earning',
  balance[0],
  'MB.',
);
console.log('Next 30 seconds at constant demand, in Mbps');
function row(rates) {
  const [Desk, Backup, Call, Phone] = rates;
  return {
    Desk,
    Backup,
    Call,
    Phone,
    Link: sum(rates),
    DeskMB: (Desk * 30) / 8,
  };
}
console.table({
  'Fixed caps': row(demand.map((x) => Math.min(x, 25))),
  'Equal borrowing': row(ordinary),
  Priority: row(boosted),
});
console.log(
  'Desk credit after priority:',
  settle(100, boosted, balance, 30, 0)[0],
  'MB',
);
