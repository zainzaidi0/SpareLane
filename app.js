'use strict';
const $ = (id) => document.getElementById(id);
const { allocate, settle } = SpareLane;
const colors = ['#82f3c6', '#859bff', '#f6b96e', '#e092de'];
const scenarios = [
  [
    ['Edit desk', 'Backup', 'Video call', 'Phone'],
    [85, 75, 4, 6],
  ],
  [
    ['Ari', 'Sam', 'Noor', 'Jo'],
    [65, 80, 45, 10],
  ],
  [
    ['Desk A', 'Desk B', 'Desk C', 'Desk D'],
    [90, 85, 80, 70],
  ],
  [
    ['Desktop', 'TV', 'Tablet', 'Phone'],
    [0, 0, 0, 0],
  ],
];
let scenario, capacity, demand, balances, time, historyRows, log, remaining;
let running = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const selected = () => Number($('person').value);
const n = (value) => String(+value.toFixed(1));
const speed = (value) => n(value) + ' <small>Mbps</small>';
const buttons = [...$('presets').children];
buttons.forEach((btn, i) => (btn.onclick = () => reset(i)));

function reset(index) {
  scenario = index;
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === index));
  capacity = +$('capacity').value;
  const [names, wants] = scenarios[index];
  demand = wants.map((d) => Math.round((d * capacity) / 100));
  balances = [240, 105, 320, 60];
  time = remaining = 0;
  log = [];
  $('person').replaceChildren();
  $('legend').replaceChildren();
  $('rows').replaceChildren();
  names.forEach((name, i) => {
    $('person').add(new Option(name, i));
    $('legend').insertAdjacentHTML(
      'beforeend',
      `<span><i style="color:${colors[i]}"></i>${name}</span>`,
    );
    $('rows').insertAdjacentHTML(
      'beforeend',
      `
      <div class="row" style="--color:${colors[i]}">
        <span class="device"><i></i>${name}</span>
        <div class="demand"><input id="slider${i}" type="range" min="0" max="${capacity}"
          value="${demand[i]}" aria-label="${name} demand in Mbps"><output id="want${i}"></output></div>
        <div class="rate"><div class="track"><div id="bar${i}"></div></div><output id="rate${i}"></output></div>
        <span id="credit${i}"></span>
      </div>`,
    );
    $('slider' + i).oninput = (e) => {
      demand[i] = +e.target.value;
      render();
    };
  });
  // Synthetic pre-roll for the chart only. Never mint credits from pre-roll.
  historyRows = Array.from({ length: 60 }, (_, t) =>
    allocate(
      capacity,
      demand.map((d, i) => d * (0.72 + 0.28 * Math.cos(t / 5 + i * 2))),
    ),
  );
  render();
}

function plot(current) {
  const points = [...historyRows, current];
  const stack = points.map(() => 159);
  let svg = '';
  colors.forEach((color, i) => {
    const lower = stack.map((y, t) => [(t * 640) / 60, y]);
    const upper = points.map((row, t) => {
      stack[t] -= (row[i] / capacity) * 156;
      return [(t * 640) / 60, stack[t]];
    });
    svg += `<polygon fill="${color}" opacity=".76" points="${[...upper, ...lower.reverse()].join(' ')}"/>
      <polyline points="${upper.join(' ')}" stroke="${color}" stroke-width="2" fill="none"/>`;
  });
  for (let y = 3; y <= 159; y += 39) {
    svg += `<path stroke="white" stroke-opacity=".17" stroke-dasharray="4 5" d="M0 ${y}h640"/>`;
  }
  $('plot').innerHTML = svg;
}

function tick() {
  if (!running) return;
  const priority = remaining ? selected() : -1;
  const rates = allocate(capacity, demand, priority);
  balances = settle(capacity, rates, balances, 1, priority);
  time++;
  if (remaining && (--remaining === 0 || balances[priority] < 1e-8))
    remaining = 0;
  historyRows.push(rates);
  historyRows.shift();
  log.push(
    rates.map((r, i) =>
      [
        time,
        scenarios[scenario][0][i],
        demand[i],
        r.toFixed(3),
        balances[i].toFixed(3),
        i === priority,
      ].join(','),
    ),
  );
  if (log.length > 3600) log.shift();
  render();
}

function render() {
  const id = selected();
  const ordinary = allocate(capacity, demand);
  const boosted = allocate(capacity, demand, id);
  const rates = remaining ? boosted : ordinary;
  const share = capacity / rates.length;
  $('time').textContent = [Math.floor(time / 60), time % 60]
    .map((x) => String(x).padStart(2, '0'))
    .join(':');
  $('play').textContent = running ? 'Pause' : 'Run';
  $('total').innerHTML = speed(rates.reduce((a, b) => a + b));
  $('share').innerHTML = speed(share);
  $('extra').innerHTML = speed(
    rates.reduce((s, r) => s + Math.max(0, r - share), 0),
  );
  plot(rates);
  rates.forEach((r, i) => {
    $('want' + i).textContent = demand[i];
    $('rate' + i).textContent = n(r);
    $('bar' + i).style.width = (r / capacity) * 100 + '%';
    $('credit' + i).textContent = n(balances[i]);
  });
  const next = settle(capacity, rates, balances, 1, remaining ? id : -1);
  const delta = next[id] - balances[id];
  $('person').disabled = !!remaining;
  $('balance').textContent = n(balances[id]);
  $('fill').style.width = balances[id] / 5 + '%';
  $('change').textContent =
    (delta >= 0 ? '+' : '') + delta.toFixed(2) + ' MB/s';
  $('before').innerHTML = speed(ordinary[id]);
  $('after').innerHTML = speed(boosted[id]);
  const gain = boosted[id] - ordinary[id];
  const blocked = balances[id] <= 1e-8 || gain < 1e-8;
  $('boost').disabled = !remaining && blocked;
  $('status').textContent = remaining
    ? 'ACTIVE'
    : blocked
      ? 'WAITING'
      : 'READY';
  $('boost').textContent = remaining
    ? 'End priority · ' + remaining + 's'
    : 'Boost for up to 30s';
  $('hint').textContent = remaining
    ? 'Above-share traffic costs 1 credit per MB.'
    : gain < 1e-8
      ? 'No gain here. Try Studio or change demand.'
      : blocked
        ? 'Lend spare capacity to earn credits.'
        : '100 MB at current rates · ' +
          Math.ceil(800 / ordinary[id]) +
          's → ' +
          Math.ceil(800 / boosted[id]) +
          's if sustained';
}
$('play').onclick = () => {
  running = !running;
  render();
};
$('person').onchange = render;
$('capacity').onchange = () => reset(scenario);
$('reset').onclick = () => reset(scenario);
$('boost').onclick = () => {
  remaining = remaining ? 0 : 30;
  if (remaining) running = true;
  render();
};
$('guide').onclick = () => document.querySelector('dialog').showModal();
$('close').onclick = () => document.querySelector('dialog').close();
$('csv').onclick = () => {
  const a = document.createElement('a');
  const rows = [
    'second,device,demand_mbps,allocated_mbps,balance_mb,priority',
    ...log.flat(),
  ];
  a.href = URL.createObjectURL(
    new Blob([rows.join('\n')], { type: 'text/csv' }),
  );
  a.download = 'sparelane.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
reset(0);
setInterval(tick, 1000);
